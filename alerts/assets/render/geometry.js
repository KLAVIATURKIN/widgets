export function hasMessage(style) {
  return Boolean(style.wide && style.message?.trim());
}

function cardSize(style, card, width, height) {
  const pad = 2 * style.padding;
  return {
    width: style[card + "-width"] ?? width + pad,
    height: style[card + "-height"] ?? height + pad
  };
}

// Preserve the V10 proportions in Auto. Explicit dimensions include the
// edge inset. The detail grid takes the space below its shared header.
export function cardGeometry(style, dense = false) {
  const pad = style.padding;
  const rows = Number(style.details) / 2 + Number(hasMessage(style));
  const naturalHeight = 190 + (rows - 1) * 84;
  const event = cardSize(style, "event", 456, 96);
  const details = cardSize(style, "details", 456, naturalHeight);
  const profile = cardSize(style, "profile", 222, 340);
  // Keep the shared header on the same pixel grid as the event card. A
  // fractional height can move the 50%-centered badge by a whole pixel.
  const header = Math.round((details.height - 2 * pad) * 96 / naturalHeight);
  const gridWidth = details.width - 2 * pad - 2;
  const rowHeight = (details.height - 2 * pad - header - 18 - (rows - 1) * 8) / rows;
  const cellScale = Math.min(gridWidth / 454, rowHeight / 76);
  const innerHeight = profile.height - 2 * pad;
  const side = Math.min(profile.width - 2 * pad, innerHeight * 222 / 340);
  const top = pad + (innerHeight - side) * 54 / 118;
  const profileScale = Math.min((profile.width - 2 * pad) / 222, innerHeight / 340);
  return {
    event, details, profile,
    grid: { header, width: gridWidth, rowHeight, scale: cellScale },
    code: {
      top, side, scale: profileScale,
      nameOffset: dense ? 18 * profileScale : 0,
      center: dense ? (pad + top) / 2 : top + side / 2
    }
  };
}

// One viewport scale for all active stages keeps the selected anchor stationary.
export function placement(style, width, height, cards = cardGeometry(style), stages = {}) {
  const top = style["top-offset"] ?? 0;
  const side = style.position === "top-center" ? 0 : style["side-offset"] ?? 0;
  const active = ["event", "details", "profile"].filter(key => stages[key] !== false);
  const maxWidth = Math.max(...active.map(key => cards[key].width), 1);
  const maxHeight = Math.max(...active.map(key => cards[key].height), 1);
  const scale = Math.min(1, width / (maxWidth + side), height / (maxHeight + top));
  return { scale, top: top * scale, side: side * scale };
}
