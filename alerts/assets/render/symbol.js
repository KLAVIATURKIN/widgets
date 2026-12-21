import { ease, progress, smooth } from "../animation/timeline.js";

// Paths share a 36-unit artboard centered at the origin. Cache the outlines,
// then move the parts independently on the same clock as the alert.
const paths = new Map();
function shape(d) {
  if (!paths.has(d)) {
    paths.set(d, new Path2D(d));
  }
  return paths.get(d);
}

const star = "M0-12 Q1-12 1.6-10.4 L4-5.2 10.1-4.4 Q13-4 11-1.6 L6.7 2.8 7.8 9 Q8.1 11.6 5.7 10.3 L0 7.4 -5.7 10.3 Q-8.1 11.6-7.8 9 L-6.7 2.8 -11-1.6 Q-13-4-10.1-4.4 L-4-5.2 -1.6-10.4 Q-1-12 0-12Z";
const twinkle = "M0-1Q.12-.12 1 0Q.12.12 0 1Q-.12.12-1 0Q-.12-.12 0-1Z";

function pulse(time, start, duration) {
  const phase = progress(time, start, duration);
  return phase === 0 || phase === 1 ? 0 : Math.sin(phase * Math.PI) ** 2;
}

function sparkle(ctx, x, y, radius) {
  if (radius > 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.fill(shape(twinkle));
    ctx.restore();
  }
}

function heart(ctx, t, paper) {
  const beat = pulse(t, 120, 330) + 0.65 * pulse(t, 470, 310);
  const squeeze = pulse(t, 0, 180) + 0.5 * pulse(t, 370, 160);
  ctx.save();
  ctx.translate(0, 1 - 1.1 * beat);
  ctx.scale(1 + 0.16 * beat + 0.05 * squeeze, 1 + 0.22 * beat - 0.12 * squeeze);
  ctx.fill(shape("M0-6 C-5-14-16-9-11-0.8 C-8 4-2 9.6 0 10 C2 9.6 8 4 11-.8 C16-9 5-14 0-6Z"));
  ctx.strokeStyle = paper;
  ctx.lineWidth = 2;
  ctx.stroke(shape("M-8.6-3.5 Q-8.4-6.8-5.5-6.6"));
  ctx.restore();
  sparkle(ctx, 12, -10 - 4 * ease(progress(t, 230, 470)), 3.8 * pulse(t, 230, 470));
  sparkle(ctx, -12, 8, 2.7 * pulse(t, 500, 400));
}

function subscription(ctx, t, paper, repeat) {
  const turn = smooth(progress(t, 130, 740));
  const hop = pulse(t, 90, 720);
  const squash = pulse(t, 0, 220) + 0.55 * pulse(t, 740, 200);
  if (repeat) {
    ctx.save();
    ctx.rotate(2 * Math.PI * turn);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 14.2, -0.5, 4.65);
    ctx.stroke();
    ctx.fill(shape("M-1-17.5L5-14.2-1-11Z"));
    ctx.restore();
    ctx.scale(0.83, 0.83);
  }
  ctx.save();
  // Give the larger ReSub star clearance from the rotating arrow.
  ctx.translate(0, squash - (repeat ? 1 : 3) * hop);
  ctx.rotate((repeat ? -1 : 1) * (2 * Math.PI / 5 * turn - 0.19 * squash));
  ctx.scale(1 + 0.09 * squash, 1 + 0.09 * hop - 0.15 * squash);
  ctx.fill(shape(star));
  ctx.restore();
  if (!repeat) {
    sparkle(ctx, -12, -10, 3.6 * pulse(t, 160, 440));
    sparkle(ctx, 12, 6, 3.3 * pulse(t, 500, 460));
  }
}

function raid(ctx, t, paper) {
  const launch = pulse(t, 110, 1100);
  const engine = Math.sin(t * 0.028) * 0.12;
  ctx.rotate(Math.PI / 4);
  ctx.translate(0, 2 - launch * 5 + pulse(t, 0, 275) * 2);
  ctx.fill(shape("M0-15 C-7-10-7-4-7 0 Q-11 2-11 9 L-5 5 H5 L11 9 Q11 2 7 0 C7-4 7-10 0-15Z"));
  ctx.save();
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.arc(0, -5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.translate(0, 7);
  ctx.scale(1, 0.68 + launch * (0.6 + engine));
  ctx.fill(shape("M-3.4 0Q-3.4 4 0 7Q3.4 4 3.4 0Z"));
}

function gift(ctx, t, paper, burst) {
  const jump = pulse(t, 240, 770);
  const lift = pulse(t, 360, 690);
  const shake = pulse(t, 0, 460) * Math.sin(t * 0.04);
  const landing = pulse(t, 940, 180);
  ctx.save();
  ctx.translate(0, 1 - jump + 1.3 * landing);
  ctx.rotate(0.12 * shake);
  ctx.scale(1 + 0.06 * landing, 1 - 0.12 * landing);
  ctx.fill(shape("M-10 2H-1.4V12H-8Q-10 12-10 10ZM1.4 2H10V10Q10 12 8 12H1.4Z"));
  ctx.translate(0, -4 * lift);
  ctx.rotate((burst ? -0.22 : 0.16) * lift);
  ctx.fill(shape("M-12-5H-1.4V0H-12ZM1.4-5H12V0H1.4Z"));
  ctx.lineWidth = 2.4;
  ctx.stroke(shape("M0-5C-3-15-13-11-5-6L0-5C3-15 13-11 5-6Z"));
  ctx.restore();
  if (burst) {
    for (let i = 0; i < 6; i++) {
      const start = 370 + (i % 3) * 65;
      const flight = ease(progress(t, start, 700));
      const side = i % 2 ? 1 : -1;
      sparkle(ctx, side * (5 + 10 * flight), 1 - 6 * (i % 3) - 3 * flight, 3.3 * pulse(t, start, 700));
    }
  }
}

function diamond(ctx, t, paper) {
  ctx.scale(1 - 0.26 * pulse(t, 210, 700), 1);
  ctx.fill(shape("M0-13L10 3 0 12-10 3Z"));
  ctx.strokeStyle = paper;
  ctx.lineWidth = 1.8;
  ctx.stroke(shape("M-10 3L0 0 10 3M0-13V0"));
}

const symbols = {
  follow: heart, sub: subscription, resub: subscription, raid,
  gift, "gift-bomb": gift, bits: diamond
};

// End each cycle at the last moving part. Hold that image during the rest.
const ends = { follow: 900, sub: 960, resub: 940, raid: 1210, gift: 1120, "gift-bomb": 1200, bits: 910 };

export function createSymbol(canvas) {
  const size = 90;
  let context, lastId, lastTime, lastColors;
  function draw(id, time, colors) {
    const t = Math.min(ends[id] ?? ends.sub, Math.max(0, time - 220) % 1920);
    if (lastId === id && lastTime === t && lastColors === colors) {
      return;
    }
    lastId = id;
    lastTime = t;
    lastColors = colors;
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
    }
    context ??= canvas.getContext("2d");
    const scale = canvas.width / 36;
    context.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    context.clearRect(-18, -18, 36, 36);
    context.fillStyle = context.strokeStyle = colors.badge;
    context.lineCap = context.lineJoin = "round";
    const paint = symbols[id] ?? subscription;
    paint(context, t, colors.pill, id === "resub" || id === "gift-bomb");
  }

  function release() {
    if (context && canvas.width !== 1) {
      canvas.width = canvas.height = 1;
    }
    lastId = lastTime = lastColors = undefined;
  }

  return { draw, release };
}
