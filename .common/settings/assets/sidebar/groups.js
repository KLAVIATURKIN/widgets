import { button } from "../ui/button/button.js";

// Keep the selected group across card refreshes; a single group has no tab bar.
export function createGroups(
  groups,
  { nav, heading, form, highlight, renderField, renderExtra, rerender }
) {
  let active = groups[0]?.id;

  function createTab(group) {
    const tab = button(group.label, () => {
      active = group.id;
      highlight(undefined);
      rerender();
      nav.querySelector('[aria-pressed="true"]')?.focus();
    });
    tab.setAttribute("aria-pressed", group.id === active);
    return tab;
  }

  return function renderGroups() {
    heading.hidden = groups.length < 2;
    nav.replaceChildren(...groups.map(createTab));
    const fields = groups.find((group) => group.id === active)?.fields ?? [];
    form.replaceChildren(...fields.map((field) => renderField(field)));
    if (renderExtra) {
      form.append(renderExtra());
    }
  };
}
