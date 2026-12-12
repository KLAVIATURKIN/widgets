import { canBindColor } from "../../config.js";
import { byId, button, el } from "../dom.js";
import { createInput } from "../inputs/index.js";
import { createDependentSettings } from "./dependent-settings.js";
import { createSettingHelp } from "./setting-help.js";

function bindingText(binding) {
  if (!binding) return "";
  const key = "{" + binding.key + "}";
  if (binding.op) return key + " " + binding.op + (binding.value === undefined ? "" : " " + JSON.stringify(binding.value));
  return key + (typeof binding.equals === "boolean" ? " = " + binding.equals : "");
}

export function createFieldRenderer({ getValue, getBinding, changeValue, commitConnection, removeBinding, highlight, openPicker, expanded = new Set(), renderExtra, isInherited }) {
  const inheritedControls = new Map();

  function renderField(field, extraControl) {
    const card = el("div", { className:"setting" });
    card.dataset.field = field.id;
    const row = el("div", { className:"row" });
    const title = el(field.children ? "h3" : "div", { className:"setting-label" });
    const controls = el("div", { className:"setting-controls" });
    const label = el("label", { textContent:field.label, htmlFor:"field-" + field.id });
    title.append(label);
    row.append(createSettingHelp(field, highlight), title, controls);
    card.append(row);

    const value = () => getValue(field.id);
    let dependents, reset;
    function refresh() {
      control.refresh?.();
      dependents?.refresh();
      if (reset) reset.hidden = isInherited(field);
    }
    const control = createInput(field, {
      getValue:value, onCommit:commitConnection,
      onChange(newValue) {
        changeValue(field, newValue, refresh);
      }
    });
    const { input, element = input } = control;
    input.id = "field-" + field.id;
    if (control.grouped) label.removeAttribute("for");
    controls.append(element);
    if (field.inherit && isInherited) {
      reset = button("↶", () => changeValue(field, field.default, refresh), {
        className:"iconBtn", title:"Use glow color", ariaLabel:"Use glow color", hidden:isInherited(field)
      });
      controls.append(reset);
      const callbacks = inheritedControls.get(field.inherit) ?? new Set();
      callbacks.add(() => { if (isInherited(field)) refresh(); });
      inheritedControls.set(field.inherit, callbacks);
    }
    if (!field.children) control.attachCard?.(card);

    const open = () => openPicker(field, input, card);
    card.addEventListener("contextmenu", event => {
      if (event.target.closest(".setting") !== card) return;
      event.preventDefault();
      open();
    });
    const colorBinding = canBindColor(field);
    const supported = field.variable !== false && (field.type === "checkbox" || field.type === "input-field" || colorBinding);
    if (supported) {
      controls.append(button("{}", open, { className:"iconBtn", title:"Event parameters", ariaLabel:"Event parameters for " + field.label }));
      if (field.type === "checkbox" || field.format === "number" || colorBinding) {
        const binding = getBinding(field.id);
        const line = el("div", { className:"binding", hidden:!binding });
        line.append(el("span", { textContent:bindingText(binding) }), button("Remove binding", () => {
          removeBinding(field.id);
          byId(input.id)?.focus();
        }));
        input.disabled = Boolean(binding) && field.type !== "checkbox" && !colorBinding;
        if (binding && field.type === "checkbox") input.setAttribute("aria-label", field.label + " fallback");
        if (input.disabled) control.disableHandle?.();
        row.append(line);
      }
    }

    dependents = createDependentSettings(field, { card, row, controls, expanded, getValue:value, renderField, renderExtra });
    if (extraControl instanceof HTMLElement) controls.append(extraControl);
    return card;
  }
  return { renderField, refreshInherited(key) { for (const refresh of inheritedControls.get(key) ?? []) refresh(); }, clearExpanded: () => expanded.clear() };
}
