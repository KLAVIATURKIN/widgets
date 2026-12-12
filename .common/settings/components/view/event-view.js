import { canBindColor } from "../../config.js";
import { el, fromMarkup } from "../dom.js";
import { createConditionComposer } from "./condition-composer.js";
import { createEventTree } from "./event-tree.js";

const markup = `
<dialog id="picker" class="picker" aria-labelledby="pickTitle">
  <div class="dialog-head"><h2 id="pickTitle">Event data</h2><button type="button" class="iconBtn" id="closePick" aria-label="Close picker">×</button></div>
  <p id="pickHint"></p>
</dialog>
`;

export function createEventView({ schema, inspector, getPacket, getBinding, onBinding, tell }) {
  const picker = fromMarkup(markup);
  const $ = id => picker.querySelector("#" + id);
  let activePick;
  const composer = createConditionComposer({
    onBinding(binding) { if (activePick) saveBinding(activePick, binding); },
    onResize:positionPicker
  });
  const json = createEventTree();
  picker.append(composer.element, json.head, json.tree);

  const pickerShade = el("div", { className:"picker-shade", hidden:true });
  pickerShade.setAttribute("aria-hidden", "true");
  const shadePanels = Array.from({ length:4 }, () => el("div"));
  pickerShade.append(...shadePanels);

  document.body.append(picker, pickerShade);

  function shadeInspector(rect, width, height) {
    const sidebar = inspector.getBoundingClientRect();
    const left = Math.max(0, sidebar.left), top = Math.max(0, sidebar.top);
    const right = Math.min(width, sidebar.right), bottom = Math.min(height, sidebar.bottom);
    const bound = (x, min, max) => Math.min(max, Math.max(min, x));
    const x1 = bound(rect.left, left, right), x2 = bound(rect.right, left, right);
    const y1 = bound(rect.top, top, bottom), y2 = bound(rect.bottom, top, bottom);
    const panels = [
      [left, top, right - left, y1 - top],
      [left, y2, right - left, bottom - y2],
      [left, y1, x1 - left, y2 - y1],
      [x2, y1, right - x2, y2 - y1]
    ];
    shadePanels.forEach((panel, i) => {
      const [x,y,w,h] = panels[i];
      Object.assign(panel.style, { left:x + "px", top:y + "px", width:Math.max(0,w) + "px", height:Math.max(0,h) + "px" });
    });
    pickerShade.hidden = right <= left || bottom <= top;
  }

  function positionPicker() {
    if (!picker.open) return;
    if (!activePick?.card.isConnected) { closePicker(); return; }
    const rect = activePick.card.getBoundingClientRect();
    const viewport = document.documentElement;
    const width = viewport.clientWidth || innerWidth;
    const height = viewport.clientHeight || innerHeight;
    shadeInspector(rect, width, height);
    const gap = 7, pad = 8;
    const below = height - rect.bottom - gap - pad;
    const above = rect.top - gap - pad;
    const useBelow = below >= Math.min(290, height / 2) || below >= above;
    picker.dataset.placement = useBelow ? "below" : "above";
    picker.style.setProperty("--available", Math.max(100, useBelow ? below : above) + "px");
    const size = picker.getBoundingClientRect();
    picker.style.left = Math.max(pad, Math.min(rect.left, width - size.width - pad)) + "px";
    picker.style.top = (useBelow ? Math.max(pad, rect.bottom + gap) : Math.max(pad, rect.top - size.height - gap)) + "px";
  }
  function closePicker(restoreFocus = false) {
    pickerShade.hidden = true;
    if (!picker.open) return;
    const owner = activePick;
    picker.close();
    activePick = undefined;
    if (restoreFocus && owner?.input.tabIndex >= 0) owner.input.focus();
  }
  picker.addEventListener("close", () => { if (!picker.open) pickerShade.hidden = true; });
  addEventListener("resize", positionPicker);
  addEventListener("scroll", event => { if (!event.target?.nodeType || !picker.contains(event.target)) positionPicker(); }, true);
  document.addEventListener("pointerdown", event => {
    if (picker.open && !picker.contains(event.target)) closePicker();
  });
  document.addEventListener("keydown", event => {
    if (picker.open && event.key === "Escape") { event.preventDefault(); closePicker(true); }
  });

  function openPicker(field, input, card) {
    const condition = field.type === "checkbox", saved = condition ? getBinding(field.id) : undefined;
    activePick = {
      field, input, card,
      start: input.type === "text" ? input.selectionStart : null,
      end: input.type === "text" ? input.selectionEnd : null
    };
    $("pickTitle").textContent = field.label + " · Event data";
    $("pickHint").textContent = field.format === "text" ? "Select a field to insert its variable at the cursor." :
      condition ? "Select a field, then build a visibility condition." :
      field.format === "number" && field.variable !== false ? "Select a number to bind it to this field." :
      canBindColor(field) ? "Select a #RRGGBB value to bind it. The chosen color remains the fallback." : "This control uses a fixed value. The event data is shown for reference.";
    composer.reset(condition, saved);
    fillTree(activePick);
    if (!picker.open) picker.show();
    positionPicker();
  }
  function fillTree(choice) {
    const packet = getPacket(choice.field);
    json.render({
      field:choice.field, packet, schemaVars:schema.events?.[packet?.type]?.variables ?? {},
      onPick:(key, value) => applyParameter(choice, key, value)
    });
    positionPicker();
  }

  function saveBinding(choice, binding) {
    closePicker();
    onBinding(choice.field, binding);
    inspector.querySelector('[data-field="' + CSS.escape(choice.field.id) + '"] button[title="Event parameters"]')?.focus();
    tell("Applied {" + binding.key + "}");
  }

  function applyParameter(choice, key, observed) {
    const { field, input, start, end } = choice;
    if (field.format === "text") {
      const token = "{" + key + "}", value = input.value, pos = start ?? value.length;
      const next = value.slice(0,pos) + token + value.slice(end ?? pos);
      if (next.length > input.maxLength) { tell("The message cannot fit this parameter."); return; }
      input.value = next;
      input.dispatchEvent(new Event("input"));
      closePicker();
      input.focus();
      input.setSelectionRange(pos + token.length, pos + token.length);
      tell("Applied {" + key + "}");
    } else if (field.type === "checkbox") {
      composer.choose(key, observed);
    } else saveBinding(choice, { key });
  }

  $("closePick").addEventListener("click", () => closePicker(true));

  return {
    open:openPicker, close:closePicker,
    refresh() { if (picker.open && activePick) fillTree(activePick); }
  };
}
