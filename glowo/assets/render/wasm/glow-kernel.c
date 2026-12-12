#include <stdint.h>
#include <wasm_simd128.h>

// Numeric buffers use the same precision and operation order as the JS renderer.
enum { WIDTH, HEIGHT, COLS, CELLS, PIXELS, DEPTH, BASELINE, RIM, OFFSETS,
       TAPS, COEFFICIENTS, SIGNALS, GRID, ROW, LAYERS, SCENE, CURVE, SCALE };
enum { REACH, SHALLOW, RED, GREEN, BLUE, CUSTOM, LAYER_SIZE };
enum { BASE_REACH, EXTRA_REACH, PEAK_REACH, STRENGTH, BASE_R, BASE_G, BASE_B };
#define AT(type, key) ((type *)(uintptr_t)config[key])
#define SHIFT 11
#define MANTISSA ((UINT64_C(1) << 52) - 1)

static inline double mix(double a, double b, double t) { return a + (b - a) * t; }
static inline double clamp(double x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline double smooth(double x) { return x * x * (3 - 2 * x); }

static inline double falloff(double distance) {
    if (distance >= 1) return 0;
    return 0.32 * smooth(clamp(1 - distance / 0.52)) +
           0.68 * smooth(clamp(1 - distance));
}

// Cubic interpolation of the normalized mantissa of x^0.82. The JS caller
// builds its coefficients and exponent scale in double precision.
static inline double reach_power(double x, const double *curve, const double *scale) {
    union { double x; uint64_t bits; } n = { .x = x };
    int exponent = (int)(n.bits >> 52) - 1023;
    if (exponent == -1023) {
        n.x *= 0x1p54;
        exponent = (int)(n.bits >> 52) - 1077;
    }
    const uint64_t f = n.bits & MANTISSA;
    const unsigned i = (unsigned)(f >> (52 - SHIFT));
    const double t = (double)(f & ((UINT64_C(1) << (52 - SHIFT)) - 1)) * 0x1p-41;
    const double *c = curve + 4 * i;
    return ((c[3] * t + c[2]) * t * t + c[1] * t + c[0]) * scale[1074 + exponent];
}

static inline uint8_t rgb_byte(double x) {
    return (uint8_t)__builtin_nearbyint(x);
}

// Four is the SIMD batch width, not the widget limit. The host allocates
// the same stride for every signal, grid cell and row sample.
enum { SIMD_BATCH = 4 };

__attribute__((export_name("layerStride")))
unsigned layer_stride(unsigned active) {
    return active < SIMD_BATCH ? SIMD_BATCH : active;
}

// Keep the steady-state loop free of wave math by specializing both entry points.
static inline __attribute__((always_inline))
void paint(const uint32_t *config, unsigned active, const float *distance,
           double radius, double half_width, double ring_width, double ring_strength) {
    const unsigned width = config[WIDTH], height = config[HEIGHT], cols = config[COLS];
    const unsigned cells = config[CELLS];
    const unsigned stride = layer_stride(active);
    uint8_t *pixels = AT(uint8_t, PIXELS);
    const float *depth = AT(float, DEPTH), *baseline = AT(float, BASELINE);
    const double *rim = AT(double, RIM), *signals = AT(double, SIGNALS);
    const uint32_t *offsets = AT(uint32_t, OFFSETS);
    const uint16_t *taps = AT(uint16_t, TAPS);
    const float *coefficients = AT(float, COEFFICIENTS);
    float *grid = AT(float, GRID);
    double *row = AT(double, ROW);
    const double *layers = AT(double, LAYERS), *scene = AT(double, SCENE);
    const double *curve = AT(double, CURVE), *scale = AT(double, SCALE);

    for (unsigned i = 0; i < cells; i++) {
        v128_t a = wasm_f64x2_splat(0), b = wasm_f64x2_splat(0);
        const unsigned end = offsets[i + 1];
        for (unsigned j = offsets[i]; j < end; j++) {
            const double *signal = signals + stride * taps[j];
            const v128_t w = wasm_f64x2_splat(coefficients[j]);
            a = wasm_f64x2_add(a, wasm_f64x2_mul(w, wasm_v128_load(signal)));
            if (active > 2) b = wasm_f64x2_add(b, wasm_f64x2_mul(w, wasm_v128_load(signal + 2)));
        }
        grid[stride * i] = (float)wasm_f64x2_extract_lane(a, 0);
        grid[stride * i + 1] = (float)wasm_f64x2_extract_lane(a, 1);
        grid[stride * i + 2] = (float)wasm_f64x2_extract_lane(b, 0);
        grid[stride * i + 3] = (float)wasm_f64x2_extract_lane(b, 1);

        // A scalar tail avoids reading a padded SIMD pair for a single extra effect.
        for (unsigned k = SIMD_BATCH; k < active; k++) {
            double sum = 0;
            for (unsigned j = offsets[i]; j < end; j++) {
                sum += coefficients[j] * signals[stride * taps[j] + k];
            }
            grid[stride * i + k] = (float)sum;
        }
    }

    for (unsigned y = 0, i = 0; y < height; y++) {
        const float *top = grid + (y >> 2) * cols * stride, *bottom = top + cols * stride;
        const double vertical = ((y & 3) + 0.5) * 0.25;
        for (unsigned col = 0; col < cols * stride; col++) row[col] = mix(top[col], bottom[col], vertical);
        for (unsigned x = 0; x < width; x++, i++) {
            uint8_t *dst = pixels + 4 * i;
            const double inset = depth[i], level = baseline[i];
            double reveal = 1, ring = 0;
            if (distance) {
                const double d = distance[i];
                reveal = smooth(clamp((radius + half_width - d) / (2 * half_width)));
                ring = ring_strength * (1 - smooth(clamp(__builtin_fabs(radius - d) / ring_width)));
            }
            if (!reveal || (inset > scene[PEAK_REACH] && !level)) {
                if (distance) {
                    dst[0] = (uint8_t)scene[BASE_R];
                    dst[1] = (uint8_t)scene[BASE_G];
                    dst[2] = (uint8_t)scene[BASE_B];
                }
                dst[3] = (uint8_t)(255 * ring + 0.5);
                continue;
            }
            const double horizontal = ((x & 3) + 0.5) * 0.25;
            const double *left = row + (x >> 2) * stride;
            double unlit = 1, unstretched = 1, weight = 0, custom_weight = 0, r = 0, g = 0, b = 0;
            for (unsigned k = 0; k < active; k++) {
                const double *layer = layers + k * LAYER_SIZE;
                double energy = clamp(mix(left[k], left[k + stride], horizontal));
                if (layer[SHALLOW]) energy *= 1 - smooth(clamp((inset / layer[SHALLOW] - 0.58) / 0.42));
                if (!energy) continue;
                unlit *= 1 - energy;
                if (layer[REACH]) unstretched *= 1 - layer[REACH] * reach_power(energy, curve, scale);
                weight += energy;
                if (layer[CUSTOM]) custom_weight += energy;
                r += energy * layer[RED];
                g += energy * layer[GREEN];
                b += energy * layer[BLUE];
            }
            const double wave = 1 - unlit, base = level * scene[STRENGTH];
            const double expanded = scene[BASE_REACH] + scene[EXTRA_REACH] * (1 - unstretched);
            const double strength = scene[STRENGTH] + (1 - scene[STRENGTH]) * wave * 0.83;
            const double radial = falloff(inset / expanded) * strength;
            double alpha = mix(base, base > radial ? base : radial, smooth(clamp(wave * 5)));
            double tint = weight ? wave * (rim[i] + 0.24 * custom_weight / weight) : 0;
            if (distance) {
                // Blend before quantization, including the ring over a partially visible halo.
                const double halo = alpha * reveal;
                const double crest = ring * (1 - halo);
                alpha = halo + crest;
                if (crest) tint = tint * halo / alpha;
            }
            dst[0] = tint ? rgb_byte(mix(scene[BASE_R], r / weight, tint)) : (uint8_t)scene[BASE_R];
            dst[1] = tint ? rgb_byte(mix(scene[BASE_G], g / weight, tint)) : (uint8_t)scene[BASE_G];
            dst[2] = tint ? rgb_byte(mix(scene[BASE_B], b / weight, tint)) : (uint8_t)scene[BASE_B];
            dst[3] = (uint8_t)(255 * alpha + 0.5);
        }
    }
}

__attribute__((export_name("render")))
void render(const uint32_t *config, unsigned active) {
    paint(config, active, 0, 0, 0, 0, 0);
}

__attribute__((export_name("renderWave")))
void render_wave(const uint32_t *config, unsigned active, const float *distance,
                 double radius, double half_width, double ring_width, double ring_strength) {
    paint(config, active, distance, radius, half_width, ring_width, ring_strength);
}
