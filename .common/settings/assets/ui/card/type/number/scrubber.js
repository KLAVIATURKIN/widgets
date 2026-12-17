import { el } from "../../../dom.js";

// Dragging and arrow keys use the same schema step and committed value as typing.
export function attachScrubber(input, field, { getValue, onChange }) {
  // Vanilla DOM port of the BeautifulUI Fine-tune Card's scrub field.
  const current = () => getValue() ?? field.auto;
  const handle = el("span", {
    className: "scrub-handle",
    textContent: "↔",
    tabIndex: 0,
    title: "Drag to adjust " + field.label
  });
  handle.setAttribute("role", "slider");
  for (const [k, v] of Object.entries({
    label: field.label + " adjustment",
    valuenow: current(),
    valuemin: field.min,
    valuemax: field.max
  })) {
    if (v != null) {
      handle.setAttribute("aria-" + k, v);
    }
  }
  const step = field.step ?? 1;
  let drag;
  function setNumber(value) {
    onChange(Number(value.toFixed(12)));
    input.value = getValue();
  }
  handle.addEventListener("pointerdown", (event) => {
    if (input.disabled || event.button !== 0) {
      return;
    }
    handle.setPointerCapture?.(event.pointerId);
    drag = { x: event.clientX, v: current() };
  });
  handle.addEventListener("pointermove", (event) => {
    if (drag) {
      setNumber(drag.v + Math.round((event.clientX - drag.x) / 2) * step);
    }
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    handle.addEventListener(event, () => {
      drag = undefined;
    });
  }
  handle.addEventListener("keydown", (event) => {
    const direction = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
    if (!direction || input.disabled) {
      return;
    }
    event.preventDefault();
    setNumber(current() + direction * step * (event.shiftKey ? 10 : 1));
  });
  const element = el("div", { className: "scrub-field" });
  element.append(handle, input);
  if (field.unit) {
    element.append(el("span", { className: "scrub-unit", textContent: field.unit }));
  }
  return {
    input,
    element,
    refresh: () => handle.setAttribute("aria-valuenow", current()),
    disableHandle() {
      handle.tabIndex = -1;
      handle.setAttribute("aria-disabled", "true");
    }
  };
}
