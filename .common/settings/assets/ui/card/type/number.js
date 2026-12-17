import { el } from "../../dom.js";
import { numberVariant } from "./number/variants.js";
import { attachScrubber } from "./number/scrubber.js";

// One input handles plain values, measured quantities and committed network ports.
export function createNumberInput(field, options) {
  const { getValue, onChange, onCommit } = options;
  const variant = numberVariant(field);
  const input = el("input", { type: "number", value: getValue() ?? "" });
  if (field.auto != null) {
    input.placeholder = "Auto";
  }
  input.dataset.variant = variant.name;
  for (const bound of ["min", "max", "step"]) {
    if (field[bound] != null) {
      input[bound] = field[bound];
    }
  }

  input.addEventListener("input", () => {
    if (input.value === "" && field.auto != null) {
      onChange(null);
    } else if (input.value !== "" && !variant.commitOnly) {
      onChange(input.value);
    }
  });
  input.addEventListener("change", () => {
    if (input.value !== "") {
      onChange(input.value);
    }
    input.value = getValue() ?? "";
    if (variant.commitOnly) {
      onCommit?.();
    }
  });

  return variant.scrub ? attachScrubber(input, field, options) : { input };
}
