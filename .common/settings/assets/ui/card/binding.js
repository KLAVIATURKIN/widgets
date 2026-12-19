import { button, iconButton } from "../button/button.js";
import { canBindChoice, canBindColor } from "../../../../runtime/config.js";
import { el } from "../dom.js";

function bindingText(binding) {
  if (!binding) {
    return "";
  }
  const key = "{" + binding.key + "}";
  if (binding.dateFormat !== undefined) {
    return [key, binding.dateFormat || "Original", binding.timeZone].filter(Boolean).join(" · ");
  }
  if (binding.op) {
    return (
      key + " " + binding.op + (binding.value === undefined ? "" : " " + JSON.stringify(binding.value))
    );
  }
  return key + (typeof binding.equals === "boolean" ? " = " + binding.equals : "");
}

// Right-click remains available for read-only inspection, even on fixed controls.
export function attachBinding(
  field,
  control,
  { card, row, controls, openPicker, getBinding, removeBinding }
) {
  const { input } = control;
  const open = () => openPicker(field, input, card);
  card.addEventListener("contextmenu", (event) => {
    if (event.target.closest(".setting") !== card) {
      return;
    }
    event.preventDefault();
    open();
  });
  const colorBinding = canBindColor(field);
  const choiceBinding = canBindChoice(field);
  const supported =
    field.variable !== false &&
    (field.type === "checkbox" || field.type === "input-field" || colorBinding || choiceBinding);
  if (supported) {
    controls.append(
      iconButton("{}", "Event parameters", open, {
        ariaLabel: "Event parameters for " + field.label
      })
    );
    if (field.type === "checkbox" || field.format === "number" || colorBinding || choiceBinding || field.bindValue) {
      const binding = getBinding(field.id);
      const line = el("div", { className: "binding", hidden: !binding });
      line.append(
        el("span", { textContent: bindingText(binding) }),
        button("Remove binding", () => {
          removeBinding(field.id);
          document.getElementById(input.id)?.focus();
        })
      );
      input.disabled = Boolean(binding) && field.format === "number";
      if (binding && !field.conditionGate && (field.type === "checkbox" || choiceBinding || field.bindValue)) {
        input.setAttribute("aria-label", field.label + " fallback");
      }
      if (input.disabled) {
        control.disableHandle?.();
      }
      row.append(line);
    }
  }
}
