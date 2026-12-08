import { literal } from "../../config.js";
import { button, el } from "../dom.js";
import { createBooleanInput } from "../inputs/boolean-input.js";
import { createFieldRenderer } from "../cards/setting-card.js";
import { createSettingHelp } from "../cards/setting-help.js";

export function createEventProfilesView({ model, getProfiles, getSelected, onPlay, onChange, onRemove, onRename, openPicker, tell }) {
  const element = el("section", { className:"event-profiles" });
  element.setAttribute("aria-label", "Event effects");
  const expanded = new Set();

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
      help:profile.builtIn ? "Enable this event in OBS and fine-tune its glow." : "Use the same event name in your Streamer.bot Action."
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
    row.append(help, heading, controls);
    card.append(row, details);

    const fine = el("div", { className:"fine-tune-body" });
    const fields = model.fields.map(field => ({
      ...field, id:"event-" + profile.id + "-" + field.id, valueKey:field.id, profileId:profile.id
    }));
    const colorId = fields.find(field => field.valueKey === "color").id;
    const renderer = createFieldRenderer({
      getValue:id => profile.values[fields.find(field => field.id === id).valueKey],
      getBinding:id => id === colorId && profile.bindColor ? { key:profile.bindColor } : undefined,
      changeValue(field, value, refresh) {
        profile.values[field.valueKey] = literal(field, value);
        refresh();
        onChange();
      },
      removeBinding() {
        delete profile.bindColor;
        onChange();
        render();
      },
      highlight() {},
      openPicker
    });
    fine.append(...fields.map(renderer.renderField));
    const actions = el("div", { className:"profile-actions" });
    const play = button("Play", () => {
      onPlay(profile);
      selectPreview();
    });
    play.dataset.playProfile = profile.id;
    play.title = "Show this event in the preview";
    actions.append(play);
    if (!profile.builtIn) actions.append(button("Remove event", () => {
      expanded.delete(profile.id);
      onRemove(profile);
      onChange();
      render();
      element.querySelector(".add-profile").focus();
    }));
    details.append(fine, actions);
    updateDetails();
    return card;
  }

  function selectPreview() {
    for (const play of element.querySelectorAll("[data-play-profile]")) {
      play.setAttribute("aria-pressed", String(play.dataset.playProfile === getSelected()));
    }
  }

  function render() {
    const profiles = getProfiles();
    const add = button("Add event", () => {
      const profile = model.add(profiles);
      if (!profile) return;
      onChange();
      render();
      element.querySelector('[data-profile="' + profile.id + '"] .profile-name').select();
    }, { className:"add-profile", disabled:profiles.filter(profile => !profile.builtIn).length >= model.maxCustom });
    element.replaceChildren(...profiles.map(renderProfile), add);
    selectPreview();
    return element;
  }

  return { render, clearExpanded:() => expanded.clear() };
}
