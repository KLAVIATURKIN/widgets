import { el } from "../../../ui/dom.js";

// Validate the Action name before replacing the current profile label.
export function createCustomName(
  profile,
  { model, getProfiles, tell, toggle, pencil, onRename, onChange }
) {
  const name = el("input", {
    type: "text",
    value: profile.name,
    maxLength: model.maxName,
    className: "profile-name"
  });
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
    if (previousName.toLowerCase() !== profile.name.toLowerCase()) {
      onRename(profile);
    }
    onChange();
  });
  return name;
}
