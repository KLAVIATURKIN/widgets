import { el } from "../../dom.js";

// Font choices and ordinary drop-downs share native select behavior.
export function createSelectInput(field, { getValue, onChange }) {
  const input = el("select");
  for (const option of field.options) {
    input.append(el("option", { value: option.value, textContent: option.label }));
  }
  input.value = getValue();
  input.addEventListener("change", () => onChange(input.value));
  return { input };
}
