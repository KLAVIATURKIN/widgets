import { cardGeometry } from "../render/geometry.js";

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

export function layout(ms, style, sequence, motion, cards = cardGeometry(style), avatarOffset = 0) {
  const { event, details, profile, detailsStart, profileStart, exitStart } = sequence;
  const pad = style.padding;
  const onlyProfile = profile && !event && !details;
  const opening = details ? (event ? move(progress(ms, detailsStart, 730)) : 1) : 0;
  const elapsed = ms - profileStart;
  const morph = onlyProfile ? 1 : move(progress(elapsed, 0, 1160));
  const narrowing = onlyProfile ? 1 : smooth(progress(elapsed, 90, 1050));
  const travel = onlyProfile ? 1 : smooth(progress(elapsed, -70, 1230));
  const startWidth = mix(cards.event.width, cards.details.width, opening);
  const startHeight = mix(cards.event.height, cards.details.height, opening);
  const header = mix(cards.event.height - 2 * pad, cards.grid.header, opening);
  const headerScale = Math.min((startWidth - 2 * pad) / 456, header / 96);
  const width = mix(startWidth, cards.profile.width, narrowing);
  const height = mix(startHeight, cards.profile.height, morph);
  const anchor = anchors[style.position];

  // Interpolate the avatar in screen space, independent of the width easing.
  const from = pad + 49 * headerScale - startWidth * anchor;
  const to = cards.profile.width * (0.5 - anchor) - avatarOffset;
  const avatarX = width * anchor + mix(from, to, travel);
  const avatarY = mix(pad + header / 2, cards.code.center, travel);
  const phase = Math.min(progress(ms, 60, 710), 1 - progress(ms, exitStart, 710));
  const offset = (1 - phase) ** 3;
  const qrTime = elapsed - (onlyProfile ? 120 : 890);
  const [dx, dy] = offsets[style.direction === "random" ? motion.direction : style.direction];
  return {
    width, height, opening, headerScale, startWidth, header, travel, avatarX, avatarY,
    panelTop: mix(pad, cards.code.top, morph),
    panelHeight: mix(header, cards.code.side, morph),
    panelWidth: mix(startWidth - 2 * pad, cards.code.side, narrowing),
    up: onlyProfile ? 1 : smooth(progress(elapsed, -50, 1050)),
    exit: onlyProfile ? 1 : smooth(progress(elapsed, -400, 390)),
    paper: onlyProfile ? 1 : smooth(progress(elapsed, 160, 730)),
    qrTime,
    reveal: smooth(progress(qrTime, 470, 530)),
    meta: smooth(progress(qrTime, 700, 490)),
    clip: 8 * (1 - ease(progress(ms, 30, 420))),
    slide: progress(ms, 10, 330),
    focus: smooth(progress(ms, 10, 310)),
    avatarScale: mix(headerScale, 26 / 64 * cards.code.scale, travel) * (0.9 + 0.1 * ease(progress(ms, 0, 440))),
    sheen: smooth(progress(ms, 430, 930)) - smooth(progress(ms, 1580, 1800)) +
      smooth(progress(elapsed, -100, 1330)) - smooth(progress(ms, exitStart - 530, 1000)),
    dx: dx * offset, dy: dy * offset,
    opacity: smooth(Math.min(1, phase * 1.65)),
    qr: style.qr === "random" ? motion.qr : style.qr
  };
}

export function cellTiming(ms, index, sequence) {
  const start = sequence.detailsStart + 130 + 155 * index;
  const show = smooth(progress(ms, start, 410));
  const value = smooth(progress(ms, start + 145, 460));
  const exit = smooth(progress(ms - sequence.profileStart, -550 + 95 * index, 435));
  return {
    show, value,
    opacity: show * (1 - exit),
    y: (1 - show) * 28 + exit * 22,
    count: ease(progress(ms, start + 180, index < 2 ? 1170 : 920))
  };
}
