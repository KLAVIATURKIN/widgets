import { el } from "../dom.js";

export function createNumberInput(field, { getValue, onChange, onCommit }) {
  const input = el("input", { type:"number", value:getValue() });
  for (const bound of ["min", "max", "step"]) if (field[bound] != null) input[bound] = field[bound];
  input.addEventListener("input", () => {
    if (input.value !== "" && field.id !== "port") onChange(input.value);
  });
  input.addEventListener("change", () => {
    if (input.value !== "") onChange(input.value);
    input.value = getValue();
    if (field.id === "port") onCommit?.();
  });
  if (field.unit !== "px" && !field.slider) return { input };

  // Vanilla DOM port of the BeautifulUI Fine-tune Card's scrub field.
  const handle = el("span", { className:"scrub-handle", textContent:"↔", tabIndex:0, title:"Drag to adjust " + field.label });
  handle.setAttribute("role", "slider");
  for (const [k,v] of Object.entries({ label:field.label + " adjustment", valuenow:getValue(), valuemin:field.min, valuemax:field.max })) {
    if (v != null) handle.setAttribute("aria-" + k, v);
  }
  const step = field.step ?? 1;
  let drag;
  function setNumber(value) { onChange(Number(value.toFixed(12))); input.value = getValue(); }
  handle.addEventListener("pointerdown", event => {
    if (input.disabled || event.button !== 0) return;
    handle.setPointerCapture?.(event.pointerId);
    drag = { x:event.clientX, v:getValue() };
  });
  handle.addEventListener("pointermove", event => {
    if (drag) setNumber(drag.v + Math.round((event.clientX - drag.x) / 2) * step);
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    handle.addEventListener(event, () => { drag = undefined; });
  }
  handle.addEventListener("keydown", event => {
    const direction = { ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1 }[event.key];
    if (!direction || input.disabled) return;
    event.preventDefault();
    setNumber(getValue() + direction * step * (event.shiftKey ? 10 : 1));
  });
  const element = el("div", { className:"scrub-field" });
  element.append(handle, input);
  if (field.unit) element.append(el("span", { className:"scrub-unit", textContent:field.unit }));
  return {
    input, element,
    refresh: () => handle.setAttribute("aria-valuenow", getValue()),
    disableHandle() { handle.tabIndex = -1; handle.setAttribute("aria-disabled", "true"); }
  };
}
