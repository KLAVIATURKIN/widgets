import { el } from "../../../ui/dom.js";
import { createRow } from "../../../ui/card/row.js";
import { createDisclosure } from "../../../ui/card/disclosure.js";
import { createRemoveButton } from "../../../ui/button/remove.js";
import { createBooleanInput } from "../../../ui/card/type/checkbox.js";
import { createCustomName } from "./custom-name.js";
import { createProfileFields } from "./profile-fields.js";

// Both event kinds share a toggle and details; only custom events are editable and removable.
export function createEventCard(
  profile,
  {
    model,
    getProfiles,
    expanded,
    expandedFields,
    highlight,
    openPicker,
    onChange,
    onRemove,
    onRename,
    onExpand,
    rerender,
    tell
  }
) {
  const help = {
    id: "profile-" + profile.id,
    label: profile.builtIn ? profile.name : "Custom event",
    previewTarget: model.previewTarget,
    help: profile.builtIn
      ? "Enable this event in OBS and fine-tune its effect."
      : "Use the same event name in your Streamer.bot Action."
  };
  const { card, row, title, controls } = createRow(help, target => highlight(target, profile.id));
  card.classList.add("event-profile");
  card.dataset.profile = profile.id;
  const details = createDisclosure({
    id: profile.id,
    label: profile.name,
    bodyId: "profile-details-" + profile.id,
    onExpand: () => onExpand?.(profile),
    expanded,
    row
  });
  const { input: toggle } = createBooleanInput(
    {},
    {
      getValue: () => profile.enabled,
      onChange(value) {
        profile.enabled = value;
        onChange();
      }
    }
  );
  toggle.setAttribute("aria-label", "Enable " + profile.name);
  controls.append(toggle, details.pencil);
  if (profile.builtIn) {
    title.append(el("h3", { textContent: profile.name }));
  } else {
    title.append(
      createCustomName(profile, {
        model,
        getProfiles,
        tell,
        toggle,
        pencil: details.pencil,
        onRename,
        onChange
      })
    );
    controls.append(createRemoveButton("Remove event", () => onRemove(profile)));
  }

  details.group.append(
    ...createProfileFields(profile, {
      model,
      expanded: expandedFields,
      highlight,
      openPicker,
      onChange,
      rerender
    })
  );
  card.append(details.body);
  return card;
}
