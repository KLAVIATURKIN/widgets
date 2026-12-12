import { button } from "../../../ui/button/button.js";
import { el } from "../../../ui/dom.js";
import { createRemoveButton } from "../../../ui/button/remove.js";

// Add, switch and remove scoped effect cards without losing unrelated expansion state.
export function createEffectList({ list, profile, expanded, scopeField, renderer, rerender, onChange }) {
  const section = el("section", { className: "field-list" });
  section.setAttribute("aria-label", "Effects");
  const add = button(
    "Add effect",
    () => {
      if (!list.add(profile.effects)) {
        return;
      }
      const field = itemField(profile.effects.length - 1);
      expanded.add(field.id);
      change(field.id);
    },
    { disabled: profile.effects.length >= list.maxItems, className: "add-effect" }
  );

  function itemField(index) {
    const item = profile.effects[index];
    const fields = list.variants[item.type];
    return scopeField(
      {
        ...list.selector,
        children: { fields },
        currentValue: () => item.type,
        updateValue(type) {
          list.changeType(profile.effects, index, type);
          change(itemField(index).id);
        }
      },
      (key) => list.keyFor(index, key),
      item
    );
  }

  function change(focus) {
    onChange();
    rerender(focus ?? add.id);
  }

  add.id = "add-effect-" + profile.id;
  profile.effects.forEach((_, index) => {
    const field = itemField(index);
    const remove = createRemoveButton("Remove effect", () => {
      for (let i = index; i < profile.effects.length; i++) {
        const prefix = itemField(i).id.replace(/type$/, "");
        for (const id of expanded) {
          if (id.startsWith(prefix)) {
            expanded.delete(id);
          }
        }
      }
      profile.effects.splice(index, 1);
      change();
    });
    section.append(renderer.renderField(field, remove));
  });
  section.append(add);
  return section;
}
