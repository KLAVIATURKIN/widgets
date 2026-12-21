import { formatDate, isDateValue, validTimeZone } from "../../../../runtime/date.js";
import { button, submitButton } from "../../ui/button/button.js";
import { fromMarkup } from "../../ui/dom.js";

const markup = `
<form class="date-composer" hidden>
  <code id="dateKey"></code>
  <div class="date-fields">
    <label>Date format
      <input id="dateFormat" list="dateFormats" autocomplete="off" spellcheck="false" maxlength="360">
    </label>
    <datalist id="dateFormats">
      <option value="YYYY-MM-DD HH:mm:ss"></option>
      <option value="DD.MM.YYYY HH:mm"></option>
      <option value="DD.MM.YYYY"></option>
      <option value="MM.YYYY"></option>
      <option value="HH:mm:ss"></option>
    </datalist>
    <label>Time zone
      <input id="dateZone" list="dateZones" placeholder="Original time" autocomplete="off" spellcheck="false" maxlength="80">
    </label>
    <datalist id="dateZones">
      <option value="UTC"></option>
      <option value="Europe/Warsaw"></option>
      <option value="+01:00"></option>
    </datalist>
  </div>
  <p>YYYY year · MM month · DD day · HH hour · mm minute · ss second · SSS millisecond</p>
  <div class="composer-controls">
    <output id="datePreview" for="dateFormat dateZone"></output>
  </div>
</form>
`;

// Edit one binding at a time. Sample values stay in the dialog and never enter the URL.
export function createDateComposer({ onBinding, onResize }) {
  const element = fromMarkup(markup);
  const format = element.querySelector("#dateFormat");
  const zone = element.querySelector("#dateZone");
  const preview = element.querySelector("#datePreview");
  const apply = submitButton("Apply");
  let selected;

  function update() {
    const pattern = format.value.trim();
    const timeZone = zone.value.trim();
    const invalidFormat = !pattern || /[{}|]/.test(pattern);
    const invalidZone = !validTimeZone(timeZone);
    apply.disabled = invalidFormat || invalidZone;
    format.setAttribute("aria-invalid", String(invalidFormat));
    zone.setAttribute("aria-invalid", String(invalidZone));
    if (invalidFormat) {
      preview.textContent = "Enter a format without { } or |.";
    } else if (invalidZone) {
      preview.textContent = "Try UTC, Europe/Warsaw or +01:00.";
    } else {
      preview.textContent = formatDate(selected.value, pattern, timeZone) || "No date in this event";
    }
    onResize();
  }

  element.querySelector(".composer-controls").append(
    button("Use original", () => onBinding({ key: selected.key, dateFormat: "" })),
    apply
  );
  format.addEventListener("input", update);
  zone.addEventListener("input", update);
  element.addEventListener("submit", event => {
    event.preventDefault();
    if (!selected || element.hidden || apply.disabled) {
      return;
    }
    const timeZone = zone.value.trim();
    onBinding({ key: selected.key, dateFormat: format.value.trim(), ...(timeZone && { timeZone }) });
  });

  function choose(key, value, saved, defaultFormat) {
    const same = selected?.key === key;
    selected = { key, value };
    element.hidden = false;
    element.querySelector("#dateKey").textContent = "{" + key + "}";
    if (!same) {
      const current = saved?.key === key ? saved : undefined;
      const suggested = isDateValue(value) && value.trim().length <= 10 ? "YYYY-MM-DD" : "YYYY-MM-DD HH:mm:ss";
      format.value = current?.dateFormat || defaultFormat || suggested;
      zone.value = current?.timeZone ?? "";
    }
    update();
  }

  return {
    element,
    choose,
    reset() {
      selected = undefined;
      element.hidden = true;
    },
    refresh(lookup) {
      if (selected) {
        selected.value = lookup(selected.key);
        update();
      }
    },
    focus() {
      format.focus();
      format.select();
    }
  };
}
