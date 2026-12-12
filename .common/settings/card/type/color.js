import { el } from "../../dom.js";

// Reflect inherited changes without firing a second input event.
export function createColorInput(_field, { getValue, onChange }) {
  const input = el("input", { type: "color", value: getValue() });
  input.addEventListener("input", () => onChange(input.value));
  return {
    input,
    refresh() {
      if (input.value !== getValue()) {
        input.value = getValue();
      }
    }
  };
}
