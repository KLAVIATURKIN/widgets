import { el } from "../dom.js";
import { createBooleanInput } from "./boolean-input.js";
import { createChoiceInput, createSelectInput } from "./choice-input.js";
import { createColorInput } from "./color-input.js";
import { createNumberInput } from "./number-input.js";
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

export function createInput(field, options) {
  const type = field.type === "input-field" ? field.format : field.type;
  const create = creators.get(type);
  if (create) return create(field, options);

  const input = el("input", { type, value:options.getValue() });
  input.addEventListener("input", () => options.onChange(input.value));
  return { input };
}
