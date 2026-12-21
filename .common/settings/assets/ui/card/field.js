import { canBindChoice } from "../../../../runtime/config.js";
import { iconButton } from "../button/button.js";
import { el } from "../dom.js";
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
  const sharedControls = new Map();

  function renderField(field, extraControl) {
    const { card, row, controls, title } = createRow(field, highlight, field.children ? "h3" : "div");
    card.dataset.field = field.id;
    const label = el("label", { textContent: field.label, htmlFor: "field-" + field.id });
    title.append(label);

    const value = () => getValue(field.id);
    let dependents, reset;
    function refresh() {
      control.refresh?.();
      for (const peer of sharedControls.get(field.valueKey) ?? []) {
        if (peer !== control) {
          peer.refresh();
        }
      }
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
    if (field.shared) {
      const peers = sharedControls.get(field.valueKey) ?? new Set();
      peers.add(control);
      sharedControls.set(field.valueKey, peers);
    }
    const { input, element = input } = control;
    input.id = "field-" + field.id;
    if (control.grouped) {
      label.removeAttribute("for");
    }
    controls.append(element);
    if (field.inherit && isInherited) {
      reset = iconButton("↶", field.resetLabel ?? "Use glow color", () => changeValue(field, field.default, refresh), {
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
      boundChoice: canBindChoice(field) && Boolean(getBinding(field.id)),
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
