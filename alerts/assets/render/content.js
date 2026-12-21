import { cellTiming } from "../animation/timeline.js";
import { hasMessage } from "./geometry.js";

const twitchAvatar = "https://static-cdn.jtvnw.net/user-default-pictures-uv/13e5fa74-defa-11e9-809c-784f43822e80-profile_image-300x300.png";
const fallbackImage = "./assets/styles/avatar.svg";
const sizes = { name: 31, event: 19, label: 14, value: 23, link: 21, meta: 14 };
const limits = { label: 18, value: 29, link: 25, meta: 16, event: 24 };
const stroke = { 400: 0, 600: 0.027, 700: 0, 800: 0.032 };

export function createContent(shell) {
  const nickname = shell.querySelector(".id");
  const badge = shell.querySelector(".event");
  const image = shell.querySelector(".face img");
  const footer = shell.querySelector(".mark");
  const link = shell.querySelector(".mark div");
  const meta = shell.querySelector(".mark small");
  const message = shell.querySelector(".message");
  const cells = Array.from(shell.querySelectorAll(".well"), (box, i) => ({
    box, number: i + 1, title: box.querySelector("span"), value: box.querySelector("b")
  }));
  let scales, geometry, source;

  image.addEventListener("error", () => {
    const failed = image.getAttribute("src");
    if (failed && failed !== fallbackImage) {
      image.src = failed === twitchAvatar ? fallbackImage : twitchAvatar;
    }
  });

  function measure() {
    // Batch the font resets, layout reads and final writes. Interleaving
    // them would force the browser to lay out the card once per label.
    const space = geometry.profile.width - 33 * geometry.code.scale;
    const items = footer.hidden ? [] : [[link, space], [meta, space]];
    const cellSpace = (geometry.grid.width - 8) / 2 - 34 * geometry.grid.scale;
    for (const cell of cells) {
      if (!cell.box.hidden && cell.box !== message) {
        cell.value.textContent = cell.full;
        cell.previous = undefined;
        items.push([cell.title, cellSpace], [cell.value, cellSpace]);
      }
    }
    for (const [element] of items) {
      element.style.fontSize = "";
    }
    const width = Math.max(1, nickname.offsetWidth);
    const height = Math.max(1, nickname.offsetHeight);
    const badgeWidth = badge.offsetWidth;
    const changes = [];
    for (const [element, limit] of items) {
      const actual = element.scrollWidth;
      if (actual > limit) {
        const size = parseFloat(getComputedStyle(element).fontSize);
        // Leave enough room for both a full timestamp and the ID on narrow QR cards.
        const minimum = element === meta ? 8 : 11;
        const fitted = Math.max(Math.min(minimum, limit / 12), size * limit / actual);
        changes.push([element, Math.min(size, fitted)]);
      }
    }
    for (const [element, size] of changes) {
      element.style.fontSize = size + "px";
    }
    const { scale, nameOffset } = geometry.code;
    const profile = Math.min(0.73 * scale, (space - 2 * nameOffset) / width, 41 * scale / height);
    scales = {
      width, height, badge: badgeWidth, profile,
      avatarOffset: nameOffset ? (width * profile + 10 * scale) / 2 : 0
    };
  }

  function prepare(style, user, counters, cards, profile) {
    geometry = cards;
    footer.hidden = !profile;
    if (profile) {
      footer.style.width = cards.profile.width + "px";
      footer.style.bottom = style.padding + 6 * cards.code.scale + "px";
      link.textContent = user.url.replace(/^https?:\/\//i, "");
      meta.textContent = user.meta;
    }
    shell.style.setProperty("--font", style.font);
    shell.style.setProperty("--weight", Number(style.weight) >= 700 ? 700 : 400);
    shell.style.setProperty("--stroke", stroke[style.weight] + "em");
    for (const [part, size] of Object.entries(sizes)) {
      const px = Math.min(limits[part] ?? 50, size * style.size / 100);
      const factor = part === "label" || part === "value" ? cards.grid.scale :
        part === "link" || part === "meta" ? cards.code.scale : 1;
      shell.style.setProperty("--" + part + "-size", px * factor + "px");
    }
    nickname.firstElementChild.textContent = user.name;
    badge.querySelector("span").textContent = user.badge;
    const next = user.avatar || twitchAvatar;
    if (next !== source) {
      source = next;
      image.src = source;
    }
    for (const cell of cells) {
      if (!counters) {
        cell.box.hidden = true;
        continue;
      }
      cell.previous = undefined;
      if (cell.box === message) {
        cell.box.hidden = !hasMessage(style);
        cell.value.textContent = style.message;
        cell.index = Number(style.details);
        continue;
      }
      cell.index = cell.number - 1;
      cell.box.hidden = cell.number > Number(style.details);
      cell.title.textContent = style["title-" + cell.number];
      cell.full = style["value-" + cell.number];
      cell.countable = counters.has(cell.number);
    }
    measure();
  }

  function drawCells(ms, sequence) {
    cells.forEach(cell => {
      if (cell.box.hidden) {
        return;
      }
      const frame = cellTiming(ms, cell.index, sequence);
      const previous = cell.previous;
      cell.previous = frame;
      if (frame.opacity !== previous?.opacity || frame.y !== previous?.y) {
        cell.box.style.opacity = frame.opacity;
        cell.box.style.transform = "translateY(" + frame.y + "px)";
      }
      if (cell.title && frame.show !== previous?.show) {
        cell.title.style.opacity = frame.show;
        cell.title.style.transform = "translateY(" + 12 * (1 - frame.show) + "px)";
      }
      if (frame.value !== previous?.value) {
        cell.value.style.opacity = frame.value;
        cell.value.style.transform = "translateY(" + 8 * (1 - frame.value) + "px)";
      }
      if (cell.countable && frame.count !== previous?.count) {
        const value = String(Math.round(Number(cell.full) * frame.count));
        if (cell.value.textContent !== value) {
          cell.value.textContent = value;
        }
      }
    });
  }

  function release() {
    // Drop the viewer image, including a possible animated avatar, while idle.
    if (source && source !== twitchAvatar) {
      image.removeAttribute("src");
      source = undefined;
    }
  }

  return { prepare, measure, drawCells, release, scales: () => scales };
}
