import { profileMatrix } from "./qr-matrix.js";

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

export function createQR(canvas) {
  const context = canvas.getContext("2d");
  let previousURL;
  let matrix;
  let margin;
  let lastFrame;

  function prepare(url) {
    if (previousURL !== url) {
      previousURL = url;
      matrix = url ? profileMatrix(url) : null;
      if (matrix) {
        // Keep module boundaries on whole canvas pixels for every QR version.
        margin = matrix.length > 53 ? 4 : 2;
        const side = matrix.length + 2 * margin;
        const pixels = side * Math.ceil(592 / side);
        if (canvas.width !== pixels) {
          canvas.width = canvas.height = pixels;
        }
      }
    }
    lastFrame = undefined;
    // From version 7 on, alignment patterns may occupy the center.
    return Boolean(matrix && matrix.length >= 45);
  }

  function square(x, y, width, radius, progress) {
    const offset = margin + (1 - progress) * width / 2;
    const side = width * progress;
    context.beginPath();
    context.roundRect(x + offset, y + offset, side, side, radius * progress);
    context.fill();
  }

  function draw(time, mode, colors) {
    if (!matrix || time === lastFrame) {
      return;
    }
    lastFrame = time;
    const size = matrix.length;
    const unit = canvas.width / (size + 2 * margin);
    context.setTransform(unit, 0, 0, unit, 0, 0);
    context.fillStyle = colors.paper;
    context.fillRect(0, 0, size + 2 * margin, size + 2 * margin);
    if (time <= 0) {
      return;
    }
    const ink = context.createLinearGradient(0, 0, size, size);
    ink.addColorStop(0, colors.ink);
    ink.addColorStop(1, colors.mid);

    function reveal(x, y) {
      if (time === 1) {
        return 1;
      }
      const t = Math.min(1, Math.max(0, (time - 0.78 * delay(mode, x, y, size)) / 0.22));
      return t * t * (3 - 2 * t);
    }

    const end = size - 7;
    matrix.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (!dark || (x < 7 && (y < 7 || y >= end)) || (x >= end && y < 7)) {
          return;
        }
        const amount = reveal(x, y);
        if (amount > 0) {
          const wave = mode === "wave" && amount < 1;
          context.fillStyle = wave ? colors.tone : ink;
          square(x, y + (wave ? 0.85 * (1 - amount) : 0), 1, size > 53 ? 0.1 : 0.28, amount);
        }
      });
    });
    for (const [x, y] of [[0, 0], [end, 0], [0, end]]) {
      const amount = reveal(x + 3, y + 3);
      if (amount > 0) {
        context.fillStyle = ink;
        square(x, y, 7, 1.56, amount);
        context.fillStyle = colors.paper;
        square(x + 1, y + 1, 5, 1.05, amount);
        context.fillStyle = ink;
        square(x + 2, y + 2, 3, 0.78, amount);
      }
    }
  }

  return { prepare, draw };
}
