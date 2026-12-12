import { el } from "../dom.js";

// Keep hover feedback within the full-height information rail.
export function createSettingHelp(field, highlight) {
  const help = el("div", { className: "setting-help" });
  const tooltip = el("p", {
    id: "help-" + field.id,
    className: "tooltip",
    textContent: field.help,
    hidden: true
  });
  tooltip.setAttribute("role", "tooltip");
  const info = el("span", { className: "info-dot", textContent: "i", tabIndex: 0 });
  info.setAttribute("aria-label", "About " + field.label);
  info.setAttribute("aria-describedby", tooltip.id);
  function hint(visible) {
    tooltip.hidden = !visible;
    highlight(visible ? field.previewTarget : undefined);
  }
  help.addEventListener("pointerenter", () => hint(true));
  help.addEventListener("pointerleave", () => hint(false));
  info.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      hint(false);
    }
  });
  help.append(info, tooltip);
  return help;
}
