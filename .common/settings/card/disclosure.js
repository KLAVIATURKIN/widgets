import { button, el } from "../dom.js";

// Share the pencil, row hit area and expanded state across event and ordinary cards.
export function createDisclosure({ id, label, bodyId, expanded, row }) {
  const body = el("div", { className: "fine-tune", id: bodyId });
  const group = el("div", { className: "fine-tune-body" });
  const pencil = button("✎", toggle, {
    className: "iconBtn",
    title: "Fine-tune " + label,
    ariaLabel: "Fine-tune " + label
  });
  body.append(group);
  pencil.setAttribute("aria-controls", body.id);

  function refresh(available = true) {
    body.hidden = !available || !expanded.has(id);
    pencil.disabled = !available;
    pencil.setAttribute("aria-expanded", String(!body.hidden));
  }

  function toggle() {
    if (pencil.disabled) {
      return;
    }
    if (expanded.has(id)) {
      expanded.delete(id);
    } else {
      expanded.add(id);
    }
    refresh();
  }

  row.addEventListener("click", (event) => {
    if (
      pencil.disabled ||
      event.target.closest(
        ".setting-controls, .setting-help, .binding, a, button, input, select, textarea"
      )
    ) {
      return;
    }
    if (event.target.closest("label")) {
      event.preventDefault();
    }
    toggle();
  });

  refresh();
  return { body, group, pencil, refresh };
}
