import { cellTiming } from "../animation/timeline.js";
import { hasMessage } from "./geometry.js";

const twitchAvatar = "https://static-cdn.jtvnw.net/user-default-pictures-uv/13e5fa74-defa-11e9-809c-784f43822e80-profile_image-300x300.png";
const fallbackImage = "./assets/styles/avatar.svg";
const sizes = { name: 31, event: 19, label: 14, value: 23, link: 21, meta: 14 };
const limits = { label: 18, value: 29, link: 25, meta: 16, event: 24 };
const stroke = { 400: 0, 600: 0.027, 700: 0, 800: 0.032 };

function fit(element, maxWidth) {
  element.style.fontSize = "";
  const width = element.scrollWidth;
  if (width > maxWidth) {
    const size = parseFloat(getComputedStyle(element).fontSize);
    element.style.fontSize = Math.min(size, Math.max(Math.min(11, maxWidth / 12), size * maxWidth / width)) + "px";
  }
}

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
    if (failed !== fallbackImage) {
      image.src = failed === twitchAvatar ? fallbackImage : twitchAvatar;
    }
  });

  function measure() {
    for (const cell of cells) {
      if (!cell.box.hidden && cell.box !== message) {
        cell.value.textContent = cell.full;
        const space = (geometry.grid.width - 8) / 2 - 34 * geometry.grid.scale;
        fit(cell.title, space);
        fit(cell.value, space);
      }
    }
    const width = Math.max(1, nickname.offsetWidth);
    const height = Math.max(1, nickname.offsetHeight);
    const space = geometry.profile.width - 33 * geometry.code.scale;
    fit(link, space);
    fit(meta, space);
    const { scale, nameOffset } = geometry.code;
    const profile = Math.min(0.73 * scale, (space - 2 * nameOffset) / width, 41 * scale / height);
    scales = {
      width, height, badge: badge.offsetWidth, profile,
      avatarOffset: nameOffset ? (width * profile + 10 * scale) / 2 : 0
    };
  }

  function prepare(style, user, counters, cards) {
    geometry = cards;
    footer.style.width = cards.profile.width + "px";
    footer.style.bottom = style.padding + 6 * cards.code.scale + "px";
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
    badge.querySelector("path").setAttribute("d", user.icon);
    const next = user.avatar || twitchAvatar;
    if (next !== source) {
      source = next;
      image.src = source;
    }
    link.textContent = user.url.replace(/^https?:\/\//i, "");
    meta.textContent = user.meta;
    for (const cell of cells) {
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
      cell.box.style.opacity = frame.opacity;
      cell.box.style.transform = "translateY(" + frame.y + "px)";
      if (cell.title) {
        cell.title.style.opacity = frame.show;
        cell.title.style.transform = "translateY(" + 12 * (1 - frame.show) + "px)";
      }
      cell.value.style.opacity = frame.value;
      cell.value.style.transform = "translateY(" + 8 * (1 - frame.value) + "px)";
      if (cell.countable) {
        const value = String(Math.round(Number(cell.full) * frame.count));
        if (cell.value.textContent !== value) {
          cell.value.textContent = value;
        }
      }
    });
  }

  return { prepare, measure, drawCells, scales: () => scales };
}
