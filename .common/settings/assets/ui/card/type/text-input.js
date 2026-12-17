import { ipv4 } from "../../../../../runtime/config.js";
import { el } from "../../dom.js";

// Free text updates live; an IP address is validated and committed on change.
export function createTextInput(field, { getValue, onChange, onCommit }) {
  const input = el("input", {
    type: "text",
    value: getValue(),
    placeholder: field.placeholder ?? "",
    maxLength: field.validate === "ipv4" ? 15 : 360
  });
  if (field.validate !== "ipv4") {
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
