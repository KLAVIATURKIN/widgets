import { literal } from "../../config.js";
import { button, el } from "../dom.js";
import { createBooleanInput } from "../inputs/boolean-input.js";
import { createFieldRenderer } from "../cards/setting-card.js";
import { createRemoveButton } from "../cards/remove-button.js";
import { createFieldList } from "../cards/field-list.js";
import { createSettingHelp } from "../cards/setting-help.js";

export function createEventProfilesView({ model, getProfiles, onChange, onRemove, onRename, highlight, openPicker, closePicker, tell }) {
  const element = el("section", { className:"event-profiles" });
  element.setAttribute("aria-label", "Event effects");
  const expanded = new Set(), expandedFields = new Set();

  function rerender(focus) {
    closePicker();
    render();
    (document.getElementById("field-" + focus) ?? document.getElementById(focus))?.focus();
  }

  function renderProfile(profile) {
    const card = el("div", { className:"setting event-profile" });
    card.dataset.profile = profile.id;
    const row = el("div", { className:"row" });
    const details = el("div", { className:"fine-tune", id:"profile-details-" + profile.id });
    const controls = el("div", { className:"setting-controls" });
    const heading = el("div", { className:"setting-label" });
    const describe = () => profile.builtIn ? profile.name : "Custom event";
    const help = createSettingHelp({
      id:"profile-" + profile.id, label:describe(),
      help:profile.builtIn ? "Enable this event in OBS and fine-tune its effect." : "Use the same event name in your Streamer.bot Action."
    }, () => {});
    const { input:toggle } = createBooleanInput({}, {
      getValue:() => profile.enabled,
      onChange(value) { profile.enabled = value; onChange(); }
    });
    toggle.setAttribute("aria-label", "Enable " + profile.name);
    const pencil = button("✎", () => toggleDetails(), {
      className:"iconBtn", title:"Fine-tune " + profile.name, ariaLabel:"Fine-tune " + profile.name
    });
    pencil.setAttribute("aria-controls", details.id);
    row.addEventListener("click", event => {
      if (!event.target.closest(".setting-help, .setting-controls, input")) toggleDetails();
    });
    function updateDetails() {
      details.hidden = !expanded.has(profile.id);
      pencil.setAttribute("aria-expanded", String(!details.hidden));
    }
    function toggleDetails() {
      if (expanded.has(profile.id)) expanded.delete(profile.id); else expanded.add(profile.id);
      updateDetails();
    }

    if (profile.builtIn) {
      heading.append(el("h3", { textContent:profile.name }));
    } else {
      const name = el("input", { type:"text", value:profile.name, maxLength:model.maxName, className:"profile-name" });
      name.setAttribute("aria-label", "Custom event name");
      name.addEventListener("input", () => name.setCustomValidity(""));
      name.addEventListener("change", () => {
        if (!model.nameAvailable(name.value, getProfiles(), profile.id)) {
          name.value = profile.name;
          tell("Enter a non-empty event name that is not already in use.");
          name.setCustomValidity("Use a unique, non-empty event name.");
          name.reportValidity();
          name.setCustomValidity("");
          return;
        }
        const previousName = profile.name;
        profile.name = name.value.trim();
        name.value = profile.name;
        toggle.setAttribute("aria-label", "Enable " + profile.name);
        pencil.setAttribute("aria-label", "Fine-tune " + profile.name);
        pencil.title = "Fine-tune " + profile.name;
        if (previousName.toLowerCase() !== profile.name.toLowerCase()) onRename(profile);
        onChange();
      });
      heading.append(name);
    }
    controls.append(toggle, pencil);
    if (!profile.builtIn) {
      controls.append(createRemoveButton("Remove event", () => {
        expanded.delete(profile.id);
        for (const id of expandedFields) if (id.startsWith("event-" + profile.id + "-")) expandedFields.delete(id);
        onRemove(profile);
        onChange();
        rerender("add-profile");
      }));
    }
    row.append(help, heading, controls);
    card.append(row, details);

    const fine = el("div", { className:"fine-tune-body" });
    const list = model.effectList, byId = new Map();
    const scopeField = (field, keyFor = key => key, item) => {
      const key = keyFor(field.id);
      const scoped = {
        ...field, id:"event-" + profile.id + "-" + key.replaceAll(".", "-"), valueKey:key, profileId:profile.id,
        ...(item && { valueStore:item.values, sourceKey:field.id }),
        ...(field.children && { children:{ ...field.children, fields:field.children.fields.map(child => scopeField(child, keyFor, item)) } })
      };
      byId.set(scoped.id, scoped);
      return scoped;
    };
    const storedValue = field => (field.valueStore ?? profile.values)[field.sourceKey ?? field.valueKey];
    const getValue = id => {
      const field = byId.get(id);
      if (field.currentValue) return field.currentValue();
      return storedValue(field) ?? (field.inherit ? profile.values[field.inherit] : undefined);
    };
    const renderer = createFieldRenderer({
      getValue,
      isInherited:field => storedValue(field) == null,
      getBinding:id => model.getBinding(profile, byId.get(id).valueKey),
      changeValue(field, value, refresh) {
        if (field.updateValue) { field.updateValue(value); return; }
        (field.valueStore ?? profile.values)[field.sourceKey ?? field.valueKey] = literal(field, value);
        refresh();
        renderer.refreshInherited(field.valueKey);
        onChange();
      },
      removeBinding(id) {
        model.setBinding(profile, byId.get(id).valueKey, undefined);
        onChange();
        rerender(id);
      },
      highlight(target) { highlight(target, profile.id); },
      renderExtra(field) {
        if (!list || field.valueKey !== list.parentField) return;
        return createFieldList({ list, profile, expanded:expandedFields, renderer, rerender, onChange,
          scopeField
        });
      },
      expanded:expandedFields,
      openPicker
    });
    fine.append(...model.fields.map(field => renderer.renderField(scopeField(field))));
    details.append(fine);
    updateDetails();
    return card;
  }

  function render() {
    const profiles = getProfiles();
    const add = button("Add event", () => {
      const profile = model.add(profiles);
      if (!profile) return;
      onChange();
      render();
      element.querySelector('[data-profile="' + profile.id + '"] .profile-name').select();
    }, { id:"add-profile", className:"add-profile", disabled:profiles.filter(profile => !profile.builtIn).length >= model.maxCustom });
    highlight();
    element.replaceChildren(...profiles.map(renderProfile), add);
    return element;
  }

  return { render, clearExpanded() { expanded.clear(); expandedFields.clear(); } };
}
