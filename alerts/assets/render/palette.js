function rgb(color) {
  return color.match(/[a-f0-9]{2}/gi).map(hex => parseInt(hex, 16));
}

function blend(left, right, amount) {
  const other = rgb(right);
  return "#" + rgb(left).map((value, i) => {
    const channel = value + (other[i] - value) * amount;
    return Math.round(channel).toString(16).padStart(2, "0");
  }).join("");
}

function hueOf(color) {
  const [red, green, blue] = rgb(color);
  const max = Math.max(red, green, blue);
  const delta = max - Math.min(red, green, blue);
  if (!delta) {
    return [0, 0];
  }
  let sector = 4 + (red - green) / delta;
  if (max === red) {
    sector = (green - blue) / delta;
  } else if (max === green) {
    sector = 2 + (blue - red) / delta;
  }
  return [360 + 60 * sector, Math.min(96, delta * 96 / 61.2)];
}

export function applyPalette(shell, style, themeColor) {
  const tone = style.color ?? themeColor;
  const night = style.material === "night";
  const board = style.theme === "board";
  const porcelain = style.theme === "porcelain";
  const bubble = style.theme === "bubble";
  const [angle, saturation] = hueOf(tone);
  const hue = (offset, light) => "hsl(" + (angle + offset) % 360 + " " + saturation + "% " + light + "%)";
  const tint = amount => blend(tone, "#ffffff", amount);
  const shade = amount => blend(tone, "#080818", amount);
  const panel = (a, b) => "linear-gradient(115deg," + a + "," + b + ")";
  const dark = shade(0.82);
  const paper = tint(0.7);
  const colors = {
    tone, paper, outer: tone, panel: panel(shade(0.71), shade(0.9)),
    pill: tint(0.32), badge: dark, well: shade(0.55), welltext: "#ffffff", link: dark,
    night: blend(tone, "#050713", style.color ? 0.85 : 0.95),
    glass: shade(0.85), glass2: shade(0.935), "pale-text": tint(0.65),
    shadow: porcelain || bubble ? "none" : "0 1px 4px #0006"
  };

  if (board) {
    Object.assign(colors, {
      outer: blend(tone, "#090d0d", 0.94),
      panel: style.color ? panel(tint(0.72), tint(0.58)) : panel(tint(0.13), tone),
      pill: night ? tint(0.5) : "#15161a",
      badge: night ? dark : tint(style.color ? 0.62 : 0.15),
      well: shade(0.94), welltext: tint(style.color ? 0.68 : 0.43),
      link: tint(style.color ? 0.64 : 0.17), glass: shade(0.69), glass2: shade(0.88)
    });
  } else if (porcelain) {
    Object.assign(colors, {
      outer: tint(0.27), panel: "linear-gradient(145deg,#fff," + tint(0.78) + ")",
      pill: tint(0.74), badge: shade(0.58), well: tint(0.66), welltext: dark,
      link: shade(0.77), glass: blend(tone, "#252938", 0.83), glass2: shade(0.86)
    });
  } else if (bubble) {
    Object.assign(colors, {
      panel: "linear-gradient(130deg," + shade(0.7) + "," + shade(0.83) + ")",
      pill: hue(35, 81), badge: shade(0.78), well: tint(0.54), welltext: shade(0.86),
      link: shade(0.8), glass: shade(0.74), glass2: shade(0.915)
    });
  } else if (style.color) {
    colors.pill = tint(0.63);
  }

  if (style.color && !board) {
    const [red, green, blue] = rgb(tone);
    const brightness = red * 0.299 + green * 0.587 + blue * 0.114;
    colors.outer = brightness < 110 ? tint(0.59) : blend(colors.outer, "#ffffff", 0.2);
  }

  function shimmer(light) {
    const stops = light
      ? [hue(0, 79), hue(-46, 74), tint(0.89), hue(0, 73), hue(43, 75), tint(0.93), hue(0, 79)]
      : [hue(0, 22), hue(-43, 37), hue(0, 19), hue(42, 38), hue(0, 20), hue(-35, 38), hue(0, 22)];
    return stops;
  }

  const lightName = night || !(board || porcelain);
  const start = shimmer(lightName);
  const end = shimmer(night || board);
  // Resolve --blend on the nickname itself, where the timeline updates it.
  const nickname = start.map((color, i) => color === end[i] ? color :
    "color-mix(in srgb," + color + "," + end[i] + " calc(100% * var(--blend)))"
  ).join(",");
  colors.oa = 1 - style.outside / 100;
  colors.ia = 1 - style.inside / 100;
  colors.pad = style.padding + "px";
  for (const [key, value] of Object.entries(colors)) {
    shell.style.setProperty("--" + key, value);
  }
  shell.classList.toggle("night", night);
  shell.classList.toggle("clear-inner", style.inside > 45);
  shell.classList.toggle("clear-outer", style.outside > 45);
  shell.classList.toggle("dark-info", !night && (porcelain || bubble));
  shell.classList.toggle("dark-name", !lightName);
  shell.classList.toggle("dark-link", !night && !board);
  return { nickname, tone, paper, badge: colors.badge, pill: colors.pill, ink: dark, mid: shade(0.62), edge: rgb(night || board ? tint(0.21) : shade(0.32)) };
}
