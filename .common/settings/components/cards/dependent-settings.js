import { button, el } from "../dom.js";

export function createDependentSettings(field, { card, controls, expanded, getValue, renderField }) {
  if (!field.children) return;
  const body = el("div", { className:"fine-tune", id:"children-" + field.id });
  const pencil = button("✎", toggle, { className:"iconBtn", title:"Fine-tune " + field.label, ariaLabel:"Fine-tune " + field.label });
  pencil.setAttribute("aria-controls", body.id);

  function refresh() {
    const available = field.children.showWhen !== "notEmpty" || String(getValue()).trim() !== "";
    body.hidden = !available || !expanded.has(field.id);
    pencil.disabled = !available;
    pencil.setAttribute("aria-expanded", String(!body.hidden));
  }
  function toggle() {
    if (pencil.disabled) return;
    if (expanded.has(field.id)) expanded.delete(field.id); else expanded.add(field.id);
    refresh();
  }

  controls.append(pencil);
  card.addEventListener("click", event => {
    if (pencil.disabled || event.target.closest(".setting") !== card ||
        event.target.closest(".setting-controls, .info-dot, .tooltip, .binding, .fine-tune, a, button, input, select, textarea")) return;
    if (event.target.closest("label")) event.preventDefault();
    toggle();
  });
  const group = el("div", { className:"fine-tune-body" });
  group.append(...field.children.fields.map(renderField));
  body.append(group);
  card.append(body);
  refresh();
  return { refresh };
}
