import { createDisclosure } from "./disclosure.js";

// A dependent card keeps its expansion choice while a parent value temporarily hides it.
export function createDependentSettings(
  field,
  { card, row, controls, expanded, getValue, boundChoice, renderField, renderExtra }
) {
  if (!field.children) {
    return;
  }
  const details = createDisclosure({
    id: field.id,
    label: field.label,
    bodyId: "children-" + field.id,
    expanded,
    row
  });
  controls.append(details.pencil);
  const children = field.children.fields;
  details.group.append(...children.map((field) => renderField(field)));
  const extra = renderExtra?.(field);
  if (extra) {
    details.body.append(extra);
  }
  card.append(details.body);

  function refresh() {
    const value = getValue();
    details.refresh(field.children.showWhen !== "notEmpty" || String(value).trim() !== "");
    children.forEach((child, index) => {
      if (Object.hasOwn(child, "showWhenParentValue")) {
        // A bound choice can activate any branch on the next event.
        const choices = [child.showWhenParentValue].flat();
        details.group.children[index].hidden = !boundChoice && !choices.includes(value);
      }
    });
  }

  refresh();
  return { refresh };
}
