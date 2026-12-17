import { hasCenterPatterns, profileMatrix } from "./qr-matrix.js";

function delay(mode, x, y, size) {
  const last = size - 1;
  switch (mode) {
    case "diagonal":
      return (x + y) / (last * 2);
    case "center":
      return Math.hypot(x - last / 2, y - last / 2) / Math.SQRT1_2 / last;
    case "mosaic":
      return ((x * 313 + y * 79 + x * y * 7) % 97) / 97;
    default:
      return (y + 2.25 + 2.2 * Math.sin(x * 0.19 + y * 0.12)) / (size + 4);
  }
}

// Keep only dark data cells and their reveal times. The three large
// position markers use their own rounded paths.
function collectModules(matrix, mode) {
  const size = matrix.length;
  const end = size - 7;
  const modules = new Float32Array(size * size * 3);
  let length = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!matrix[y][x] || (x < 7 && (y < 7 || y >= end)) || (x >= end && y < 7)) {
        continue;
      }
      modules[length++] = x;
      modules[length++] = y;
      modules[length++] = 0.78 * delay(mode, x, y, size);
    }
  }
  return modules.subarray(0, length);
}

export function createQR(canvas) {
  let context, ink, previousURL, bytes, modules, previousMode, margin, lastFrame;
  let size, pending;

  function cancelPending() {
    if (pending !== undefined) {
      cancelIdleCallback(pending);
      pending = undefined;
    }
  }

  function build(mode) {
    const matrix = profileMatrix(bytes);
    size = matrix.length;
    modules = collectModules(matrix, mode);
    previousMode = mode;
  }

  function prepare(url, mode) {
    cancelPending();
    if (!url && canvas.width > 1) {
      canvas.width = canvas.height = 1;
    }
    if (previousURL !== url) {
      previousURL = url;
      bytes = url ? new TextEncoder().encode(url) : null;
      modules = undefined;
    }
    ink = undefined;
    lastFrame = undefined;
    // Feed the encoder during idle time before the QR appears. A seek or
    // QR-only event can still request the exact frame synchronously.
    if (bytes && (!modules || previousMode !== mode) && typeof requestIdleCallback === "function") {
      pending = requestIdleCallback(() => {
        pending = undefined;
        build(mode);
      });
    }
    return Boolean(bytes && hasCenterPatterns(bytes));
  }

  function setup(size, colors) {
    // Defer allocating the drawing surface until the QR is visible.
    margin = size > 53 ? 4 : 2;
    const side = size + 2 * margin;
    const pixels = side * Math.ceil(592 / side);
    if (canvas.width !== pixels) {
      canvas.width = canvas.height = pixels;
    }
    context ??= canvas.getContext("2d");
    const unit = pixels / side;
    context.setTransform(unit, 0, 0, unit, 0, 0);
    ink = context.createLinearGradient(0, 0, size, size);
    ink.addColorStop(0, colors.ink);
    ink.addColorStop(1, colors.mid);
  }

  function square(x, y, width, radius, progress) {
    const offset = margin + (1 - progress) * width / 2;
    const side = width * progress;
    context.roundRect(x + offset, y + offset, side, side, radius * progress);
  }

  function reveal(time, start) {
    const t = Math.min(1, Math.max(0, (time - start) / 0.22));
    return t * t * (3 - 2 * t);
  }

  function draw(time, mode, colors) {
    if (!bytes || (time === lastFrame && mode === previousMode)) {
      return;
    }
    if (!modules || mode !== previousMode) {
      cancelPending();
      build(mode);
    }
    if (!ink) {
      setup(size, colors);
    }
    lastFrame = time;
    context.fillStyle = colors.paper;
    context.fillRect(0, 0, size + 2 * margin, size + 2 * margin);
    if (time <= 0) {
      return;
    }

    // Batch the paths by paint so a dense link never creates thousands of
    // individual gradient fills. Only the wave has a second paint.
    const wave = mode === "wave" && time < 1;
    for (let pass = 0; pass <= Number(wave); pass++) {
      context.fillStyle = pass ? colors.tone : ink;
      context.beginPath();
      for (let i = 0; i < modules.length; i += 3) {
        const start = modules[i + 2];
        const done = time >= start + 0.22;
        if (time <= start || (wave && done === Boolean(pass))) {
          continue;
        }
        const amount = done ? 1 : reveal(time, start);
        const x = modules[i];
        const y = modules[i + 1] + (pass ? 0.85 * (1 - amount) : 0);
        // At this density the former rounding was a fraction of a
        // display pixel. Square modules keep the path cheap and legible.
        if (size > 53) {
          const offset = margin + (1 - amount) / 2;
          let width = amount;
          // Adjacent, fully revealed modules form a single scanline run.
          while (done && modules[i + 3] === x + width && modules[i + 4] === y && time >= modules[i + 5] + 0.22) {
            i += 3;
            width++;
          }
          context.rect(x + offset, y + offset, width, amount);
        } else {
          square(x, y, 1, 0.28, amount);
        }
      }
      context.fill();
    }

    const end = size - 7;
    for (const [x, y] of [[0, 0], [end, 0], [0, end]]) {
      const amount = reveal(time, 0.78 * delay(mode, x + 3, y + 3, size));
      if (amount > 0) {
        context.fillStyle = ink;
        context.beginPath();
        square(x, y, 7, 1.56, amount);
        square(x + 1, y + 1, 5, 1.05, amount);
        square(x + 2, y + 2, 3, 0.78, amount);
        context.fill("evenodd");
      }
    }
  }

  function release() {
    prepare("");
  }

  return { prepare, draw, release };
}
