const offsets = { bottom: [0, 106], right: [135, 0], left: [-135, 0], top: [0, -106] };
const qrModes = ["wave", "diagonal", "center", "mosaic"];
const anchors = { "top-left": 0, "top-center": 0.5, "top-right": 1 };

export function chooseMotion(random = Math.random) {
  return {
    direction: Object.keys(offsets)[Math.floor(random() * 4)],
    qr: qrModes[Math.floor(random() * 4)]
  };
}

export function progress(ms, start, duration) {
  return Math.min(1, Math.max(0, (ms - start) / duration));
}

export function smooth(t) {
  return t * t * (3 - 2 * t);
}

export function ease(t) {
  return 1 - (1 - t) ** 4;
}

export function mix(from, to, amount) {
  return from + (to - from) * amount;
}

function move(t) {
  return t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3;
}

export function hasMessage(style) {
  return Boolean(style.wide && style.message?.trim());
}

function extraHeight(style) {
  const rows = (style.details === "4" ? 1 : 0) + Number(hasMessage(style));
  return rows * 84;
}

// Fit the full sequence once. The top anchor must not shift as panels resize.
export function placement(style, width, height) {
  const top = style["top-offset"];
  const side = style.position === "top-center" ? 0 : style["side-offset"];
  const maxHeight = Math.max(340, 190 + extraHeight(style));
  const pad = 2 * style.padding;
  const scale = Math.min(1, width / (456 + pad + side), height / (maxHeight + pad + top));
  return { scale, top: top * scale, side: side * scale };
}

export function layout(ms, style, hasProfile, motion) {
  const pad = style.padding;
  const extra = extraHeight(style);
  const opening = move(progress(ms, 1060, 730));
  const profile = hasProfile ? move(progress(ms, 4150, 1160)) : 0;
  const narrowing = hasProfile ? smooth(progress(ms, 4240, 1050)) : 0;
  const travel = hasProfile ? smooth(progress(ms, 4080, 1230)) : 0;
  const startWidth = 456 + 2 * pad;
  const endWidth = 222 + 2 * pad;
  const width = mix(startWidth, endWidth, narrowing);
  const height = 96 + 2 * pad + (94 + extra) * opening + (150 - extra) * profile;
  const anchor = anchors[style.position];

  // Interpolate in screen space about the fixed top anchor. Using local
  // coordinates alone would bend the path as the outside card changes width.
  const from = pad + 49 - startWidth * anchor;
  const to = endWidth * (0.5 - anchor);
  const avatarX = width * anchor + mix(from, to, travel);
  const avatarY = pad + mix(48, 165, travel);
  const phase = Math.min(progress(ms, 60, 710), 1 - progress(ms, 12230, 710));
  const offset = (1 - phase) ** 3;
  const [dx, dy] = offsets[style.direction === "random" ? motion.direction : style.direction];
  return {
    width, height, opening, profile, travel, avatarX, avatarY,
    dx: dx * offset, dy: dy * offset,
    opacity: smooth(Math.min(1, phase * 1.65)),
    qr: style.qr === "random" ? motion.qr : style.qr
  };
}

export function cellTiming(ms, index, hasProfile) {
  const start = 1190 + 155 * index;
  const show = smooth(progress(ms, start, 410));
  const value = smooth(progress(ms, start + 145, 460));
  const exit = hasProfile ? smooth(progress(ms, 3600 + 95 * index, 435)) : 0;
  return {
    show, value,
    opacity: show * (1 - exit),
    y: (1 - show) * 28 + exit * 22,
    count: ease(progress(ms, start + 180, index < 2 ? 1170 : 920))
  };
}
