import { button, el } from "../dom.js";
import { createInput } from "./type/index.js";
import { createDependentSettings } from "./dependents.js";
import { createRow } from "./row.js";
import { attachBinding } from "./binding.js";

// Compose a typed input with optional inheritance, event bindings and children.
export function createFieldRenderer({
  getValue,
  getBinding,
  changeValue,
  commitConnection,
  removeBinding,
  highlight,
  openPicker,
  expanded = new Set(),
  renderExtra,
  isInherited
}) {
  const inheritedControls = new Map();

  function renderField(field, extraControl) {
    const { card, row, controls, title } = createRow(field, highlight, field.children ? "h3" : "div");
    card.dataset.field = field.id;
    const label = el("label", { textContent: field.label, htmlFor: "field-" + field.id });
    title.append(label);

    const value = () => getValue(field.id);
    let dependents, reset;
    function refresh() {
      control.refresh?.();
      dependents?.refresh();
      if (reset) {
        reset.hidden = isInherited(field);
      }
    }
    const control = createInput(field, {
      getValue: value,
      onCommit: commitConnection,
      onChange(newValue) {
        changeValue(field, newValue, refresh);
      }
    });
    const { input, element = input } = control;
    input.id = "field-" + field.id;
    if (control.grouped) {
      label.removeAttribute("for");
    }
    controls.append(element);
    if (field.inherit && isInherited) {
      reset = button("↶", () => changeValue(field, field.default, refresh), {
        className: "iconBtn",
        title: "Use glow color",
        ariaLabel: "Use glow color",
        hidden: isInherited(field)
      });
      controls.append(reset);
      const callbacks = inheritedControls.get(field.inherit) ?? new Set();
      callbacks.add(() => {
        if (isInherited(field)) {
          refresh();
        }
      });
      inheritedControls.set(field.inherit, callbacks);
    }
    if (!field.children) {
      control.attachCard?.(card);
    }

    attachBinding(field, control, { card, row, controls, openPicker, getBinding, removeBinding });
    dependents = createDependentSettings(field, {
      card,
      row,
      controls,
      expanded,
      getValue: value,
      renderField,
      renderExtra
    });
    if (extraControl) {
      controls.append(extraControl);
    }
    return card;
  }
  return {
    renderField,
    refreshInherited(key) {
      for (const refresh of inheritedControls.get(key) ?? []) {
        refresh();
      }
    },
    clearExpanded: () => expanded.clear()
  };
}
