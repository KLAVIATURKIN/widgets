import { button } from "../../button/button.js";
import { el } from "../../dom.js";

// A segmented switch selects exactly one option.
export function createChoiceInput(field, { getValue, onChange }) {
  const input = el("div", { className: "segment" });
  input.setAttribute("role", "group");
  input.setAttribute("aria-label", field.label);
  for (const option of field.options) {
    const node = button(option.label, () => {
      onChange(option.value);
      for (const sibling of input.children) {
        sibling.setAttribute("aria-pressed", String(sibling === node));
      }
    });
    node.setAttribute("aria-pressed", String(option.value === getValue()));
    input.append(node);
  }
  return { input, grouped: true };
}
