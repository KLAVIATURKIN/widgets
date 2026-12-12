import { button, el } from "../dom.js";

export function createChoiceInput(field, { getValue, onChange }) {
  const input = el("div", { className:"segment" });
  input.setAttribute("role", "group");
  input.setAttribute("aria-label", field.label);
  for (const option of field.options) {
    const node = button(option.label, () => {
      onChange(option.value);
      for (const sibling of input.children) sibling.setAttribute("aria-pressed", String(sibling === node));
    });
    node.setAttribute("aria-pressed", String(option.value === getValue()));
    input.append(node);
  }
  return { input, grouped:true };
}

export function createSelectInput(field, { getValue, onChange }) {
  const input = el("select");
  for (const option of field.options) input.append(el("option", { value:option.value, textContent:option.label }));
  input.value = getValue();
  input.addEventListener("change", () => onChange(input.value));
  return { input };
}
