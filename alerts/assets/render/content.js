import { cellTiming, hasMessage } from "../animation/timeline.js";

const fallbackImage = "./assets/styles/avatar.svg";
const sizes = { name: 31, event: 19, label: 14, value: 23, link: 21, meta: 14 };
const limits = { label: 18, value: 29, link: 25, meta: 16, event: 24 };
const stroke = { 400: 0, 600: 0.027, 700: 0, 800: 0.032 };

function fit(element, maxWidth) {
  element.style.fontSize = "";
  const width = element.scrollWidth;
  if (width > maxWidth) {
    const size = parseFloat(getComputedStyle(element).fontSize);
    element.style.fontSize = Math.max(11, size * maxWidth / width) + "px";
  }
}

export function createContent(shell) {
  const nickname = shell.querySelector(".id");
  const badge = shell.querySelector(".event");
  const image = shell.querySelector(".face img");
  const link = shell.querySelector(".mark div");
  const meta = shell.querySelector(".mark small");
  const message = shell.querySelector(".message");
  const cells = Array.from(shell.querySelectorAll(".well"), (box, i) => ({
    box, number: i + 1, title: box.querySelector("span"), value: box.querySelector("b")
  }));
  let scales;

  image.addEventListener("error", () => {
    if (image.getAttribute("src") !== fallbackImage) {
      image.src = fallbackImage;
    }
  });

  function measure() {
    for (const cell of cells) {
      if (!cell.box.hidden && cell.box !== message) {
        cell.value.textContent = cell.full;
        fit(cell.title, 189);
        fit(cell.value, 189);
      }
    }
    fit(link, 207);
    fit(meta, 207);
    scales = {
      name: Math.min(1, (313 - badge.offsetWidth) / nickname.offsetWidth, 50 / nickname.offsetHeight),
      profile: Math.min(0.73, 206 / nickname.offsetWidth, 41 / nickname.offsetHeight)
    };
  }

  function prepare(style, user, counters) {
    shell.style.setProperty("--font", style.font);
    shell.style.setProperty("--weight", Number(style.weight) >= 700 ? 700 : 400);
    shell.style.setProperty("--stroke", stroke[style.weight] + "em");
    for (const [part, size] of Object.entries(sizes)) {
      const px = Math.min(limits[part] ?? 50, size * style.size / 100);
      shell.style.setProperty("--" + part + "-size", px + "px");
    }
    nickname.firstElementChild.textContent = user.name;
    badge.querySelector("span").textContent = user.badge;
    badge.querySelector("path").setAttribute("d", user.icon);
    const source = user.avatar || fallbackImage;
    if (image.getAttribute("src") !== source) {
      image.src = source;
    }
    link.textContent = user.url.replace("https://", "");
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

  function drawCells(ms, hasProfile) {
    cells.forEach(cell => {
      if (cell.box.hidden) {
        return;
      }
      const frame = cellTiming(ms, cell.index, hasProfile);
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
