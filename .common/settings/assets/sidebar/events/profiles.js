import { button } from "../../ui/button/button.js";
import { el } from "../../ui/dom.js";
import { createEventCard } from "./profile/event-card.js";

// Keep expansion and focus stable while event or effect cards are rebuilt.
export function createEventProfilesView({
  model,
  getProfiles,
  onChange,
  onRemove,
  onRename,
  onExpand,
  highlight,
  openPicker,
  closePicker,
  tell
}) {
  const element = el("section", { className: "event-profiles" });
  element.setAttribute("aria-label", "Event effects");
  const expanded = new Set();
  const expandedFields = new Set();

  function rerender(focus) {
    closePicker();
    render();
    (document.getElementById("field-" + focus) ?? document.getElementById(focus))?.focus();
  }

  function remove(profile) {
    expanded.delete(profile.id);
    for (const id of expandedFields) {
      if (id.startsWith("event-" + profile.id + "-")) {
        expandedFields.delete(id);
      }
    }
    onRemove(profile);
    onChange();
    rerender("add-profile");
  }

  function renderProfile(profile) {
    return createEventCard(profile, {
      model,
      getProfiles,
      expanded,
      expandedFields,
      onChange,
      onRemove: remove,
      onRename,
      onExpand,
      highlight,
      openPicker,
      rerender,
      tell
    });
  }

  function render() {
    const profiles = getProfiles();
    const add = button(
      "Add event",
      () => {
        const profile = model.add(profiles);
        if (!profile) {
          return;
        }
        onChange();
        render();
        element.querySelector('[data-profile="' + profile.id + '"] .profile-name').select();
      },
      {
        id: "add-profile",
        className: "add-profile",
        disabled: profiles.filter((profile) => !profile.builtIn).length >= model.maxCustom
      }
    );
    highlight();
    element.replaceChildren(...profiles.map(renderProfile), add);
    return element;
  }

  return {
    render,
    clearExpanded() {
      expanded.clear();
      expandedFields.clear();
    }
  };
}
