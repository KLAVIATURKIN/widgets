import { el } from "../dom.js";

export function createColorInput(_field, { getValue, onChange }) {
  const input = el("input", { type:"color", value:getValue() });
  input.addEventListener("input", () => onChange(input.value));
  return { input, refresh() { if (input.value !== getValue()) input.value = getValue(); } };
}
