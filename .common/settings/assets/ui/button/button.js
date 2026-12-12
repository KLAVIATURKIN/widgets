import { el } from "../dom.js";

// Feature modules own actions and labels. These controls own button semantics.
export function button(text, onClick, options = {}) {
  const node = el("button", { type: "button", textContent: text, ...options });
  if (onClick) {
    node.addEventListener("click", onClick);
  }
  return node;
}

// A form handles submission, including the Enter key.
export function submitButton(text, options = {}) {
  return button(text, null, { type: "submit", className: "primary", ...options });
}

// Keep an accessible name even when only a glyph or SVG is visible.
export function iconButton(glyph, label, onClick, options = {}) {
  return button(glyph, onClick, {
    className: "iconBtn",
    title: label,
    ariaLabel: label,
    ...options
  });
}
