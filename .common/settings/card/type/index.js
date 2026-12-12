import { el } from "../../dom.js";
import { createBooleanInput } from "./checkbox.js";
import { createChoiceInput } from "./switch.js";
import { createSelectInput } from "./drop-down.js";
import { createColorInput } from "./color.js";
import { createNumberInput } from "./number.js";
import { createTextInput } from "./text-input.js";

const creators = new Map([
  ["checkbox", createBooleanInput],
  ["switch", createChoiceInput],
  ["font", createSelectInput],
  ["select", createSelectInput],
  ["color", createColorInput],
  ["number", createNumberInput],
  ["text", createTextInput]
]);

// Both top-level settings and nested cards use this registry.
export function createInput(field, options) {
  const type = field.type === "input-field" ? field.format : field.type;
  const create = creators.get(type);
  if (create) {
    return create(field, options);
  }

  const input = el("input", { type, value: options.getValue() });
  input.addEventListener("input", () => options.onChange(input.value));
  return { input };
}
