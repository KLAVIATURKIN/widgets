import { fromMarkup } from "../dom.js";
import { iconButton } from "./button.js";

// Event and effect lists share this accessible delete control.
export function createRemoveButton(label, onClick) {
  const control = iconButton("", label, onClick, { className: "iconBtn remove-button" });
  control.append(
    fromMarkup(`
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
      stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7"/>
    </svg>
  `)
  );
  return control;
}
