import { button, el } from "../dom.js";

export function createDependentSettings(field, { card, row, controls, expanded, getValue, renderField, renderExtra }) {
  if (!field.children) return;
  const body = el("div", { className:"fine-tune", id:"children-" + field.id });
  const pencil = button("✎", toggle, { className:"iconBtn", title:"Fine-tune " + field.label, ariaLabel:"Fine-tune " + field.label });
  pencil.setAttribute("aria-controls", body.id);

  function refresh() {
    const value = getValue();
    const available = field.children.showWhen !== "notEmpty" || String(value).trim() !== "";
    body.hidden = !available || !expanded.has(field.id);
    pencil.disabled = !available;
    pencil.setAttribute("aria-expanded", String(!body.hidden));
    field.children.fields.forEach((child, index) => {
      if (Object.hasOwn(child, "showWhenParentValue")) {
        group.children[index].hidden = value !== child.showWhenParentValue;
      }
    });
  }
  function toggle() {
    if (pencil.disabled) return;
    if (expanded.has(field.id)) expanded.delete(field.id); else expanded.add(field.id);
    refresh();
  }

  controls.append(pencil);
  row.addEventListener("click", event => {
    if (pencil.disabled ||
        event.target.closest(".setting-controls, .setting-help, .binding, a, button, input, select, textarea")) return;
    if (event.target.closest("label")) event.preventDefault();
    toggle();
  });
  const group = el("div", { className:"fine-tune-body" });
  group.append(...field.children.fields.map(renderField));
  body.append(group);
  const extra = renderExtra?.(field);
  if (extra) body.append(extra);
  card.append(body);
  refresh();
  return { refresh };
}
