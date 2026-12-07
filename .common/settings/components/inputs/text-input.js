import { ipv4 } from "../../config.js";
import { el } from "../dom.js";

export function createTextInput(field, { getValue, onChange, onCommit }) {
  const input = el("input", { type:"text", value:getValue(), maxLength:field.validate === "ipv4" ? 15 : 360 });
  if (field.validate !== "ipv4") {
    input.addEventListener("input", () => onChange(input.value));
    return { input };
  }
  input.inputMode = "decimal";
  input.spellcheck = false;
  input.addEventListener("input", () => input.setCustomValidity(""));
  input.addEventListener("change", () => {
    const value = input.value.trim() ? ipv4(input.value) : field.default;
    if (!value) {
      input.setCustomValidity("Enter an IPv4 address, for example 127.0.0.1.");
      input.reportValidity();
      return;
    }
    input.setCustomValidity("");
    input.value = value;
    onChange(value);
    onCommit?.();
  });
  return { input };
}
