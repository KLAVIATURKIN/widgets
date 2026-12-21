import { iconButton } from "../../ui/button/button.js";
import { createPlacement } from "./placement.js";
import {
  canBindChoice, canBindColor, decodeTextBinding, encodeTextBinding, getVariable, textTokens
} from "../../../../runtime/config.js";
import { isDateValue } from "../../../../runtime/date.js";
import { el, fromMarkup } from "../../ui/dom.js";
import { createConditionComposer } from "./condition-composer.js";
import { createDateComposer } from "./date-composer.js";
import { createEventTree } from "./event-tree.js";

const markup = `
<dialog id="picker" class="picker" aria-labelledby="pickTitle">
  <div class="dialog-head"><h2 id="pickTitle">Event data</h2></div>
  <p id="pickHint"></p>
</dialog>
`;

// Hints describe the same binding choices as the event tree.
function bindingHint(field) {
  if (field.variable === false) {
    return "This control uses a fixed value. The event data is shown for reference.";
  }
  if (field.bindValue) {
    return "Select a value or choose a green date to set its format. Missing fields use the typed fallback.";
  }
  if (field.format === "text") {
    return "Insert a variable at the cursor. Select a green date to choose its format.";
  }
  if (field.type === "checkbox") {
    return "Select a field and a condition. Empty includes missing, null and blank text. Zero and false count as values.";
  }
  if (field.format === "number" && field.variable !== false) {
    return "Select a number to bind it to this field.";
  }
  if (canBindChoice(field)) {
    return "Select a value matching one of the available options. The current choice is the fallback.";
  }
  if (canBindColor(field)) {
    return "Select a #RRGGBB value to bind it. The chosen color remains the fallback.";
  }
  return "This control uses a fixed value. The event data is shown for reference.";
}

// A caret inside a date token edits that occurrence, even if the same key appears twice.
function dateAtCursor(choice, lookup) {
  for (const match of choice.input.value.matchAll(textTokens)) {
    const end = match.index + match[0].length;
    if (choice.start < match.index || choice.end > end || choice.start === end || choice.end === match.index) {
      continue;
    }
    const binding = decodeTextBinding(match[1]);
    if (binding && (binding.dateFormat !== undefined || isDateValue(lookup(binding.key)))) {
      choice.start = match.index;
      choice.end = end;
      return binding;
    }
  }
}

// Bind values, compose conditions or insert a token at the saved text selection.
export function createEventView({ schema, inspector, getPacket, getBinding, onBinding, tell }) {
  const picker = fromMarkup(markup);
  const $ = (id) => picker.querySelector("#" + id);
  let activePick;
  const composer = createConditionComposer({
    onBinding(binding) {
      if (activePick) {
        saveBinding(activePick, binding);
      }
    },
    onResize: () => positionPicker()
  });
  const dates = createDateComposer({
    onBinding(binding) {
      if (activePick) {
        applyText(activePick, binding);
      }
    },
    onResize: () => positionPicker()
  });
  const lookup = key => getVariable(schema, getPacket(), key);
  const json = createEventTree();
  picker.append(composer.element, dates.element, json.head, json.tree);

  const pickerShade = el("div", { className: "picker-shade", hidden: true });
  pickerShade.setAttribute("aria-hidden", "true");
  const shadePanels = Array.from({ length: 4 }, () => el("div"));
  pickerShade.append(...shadePanels);

  document.body.append(picker, pickerShade);

  const positionPicker = createPlacement({
    picker,
    inspector,
    pickerShade,
    shadePanels,
    getOwner: () => activePick,
    closePicker
  });

  function closePicker(restoreFocus = false) {
    pickerShade.hidden = true;
    if (!picker.open) {
      return;
    }
    const owner = activePick;
    picker.close();
    activePick = undefined;
    if (restoreFocus && owner?.input.tabIndex >= 0) {
      owner.input.focus();
    }
  }
  picker.addEventListener("close", () => {
    if (!picker.open) {
      pickerShade.hidden = true;
    }
  });
  addEventListener("resize", positionPicker);
  addEventListener(
    "scroll",
    (event) => {
      if (!event.target?.nodeType || !picker.contains(event.target)) {
        positionPicker();
      }
    },
    true
  );
  document.addEventListener("pointerdown", (event) => {
    if (picker.open && !picker.contains(event.target)) {
      closePicker();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (picker.open && event.key === "Escape") {
      event.preventDefault();
      closePicker(true);
    }
  });

  function openPicker(field, input, card) {
    const condition = field.type === "checkbox";
    activePick = {
      field,
      input,
      card,
      start: input.type === "text" ? input.selectionStart : null,
      end: input.type === "text" ? input.selectionEnd : null
    };
    $("pickTitle").textContent = field.label + " · Event data";
    $("pickHint").textContent = bindingHint(field);
    const inline = field.format === "text" && field.variable !== false && !field.bindValue;
    const saved = inline ? dateAtCursor(activePick, lookup) : getBinding(field);
    activePick.saved = saved;
    composer.reset(condition, condition ? saved : undefined, field.defaultCondition);
    dates.reset();
    if (saved && field.format === "text") {
      const current = lookup(saved.key);
      if (saved.dateFormat !== undefined || isDateValue(current) || (current == null && field.defaultDateFormat)) {
        dates.choose(saved.key, current, saved, field.defaultDateFormat);
      }
    }
    fillTree(activePick);
    if (!picker.open) {
      picker.show();
    }
    positionPicker();
  }

  function fillTree(choice) {
    const packet = getPacket();
    json.render({
      field: choice.field,
      packet,
      schemaVars: schema.events?.[packet?.type]?.variables ?? {},
      onPick: (key, value) => applyParameter(choice, key, value)
    });
  }

  function saveBinding(choice, binding) {
    closePicker();
    onBinding(choice.field, binding);
    inspector
      .querySelector(
        '[data-field="' + CSS.escape(choice.field.id) + '"] button[title="Event parameters"]'
      )
      ?.focus();
    tell("Applied {" + binding.key + "}");
  }

  function applyText(choice, binding) {
    const { field, input, start, end } = choice;
    if (!field.bindValue) {
      const token = "{" + encodeTextBinding(binding) + "}";
      const value = input.value;
      const pos = start ?? value.length;
      const next = value.slice(0, pos) + token + value.slice(end ?? pos);
      if (next.length > input.maxLength) {
        tell("The message cannot fit this parameter.");
        return;
      }
      input.value = next;
      input.dispatchEvent(new Event("input"));
      closePicker();
      input.focus();
      input.setSelectionRange(pos + token.length, pos + token.length);
      tell("Applied {" + binding.key + "}");
    } else {
      saveBinding(choice, binding);
    }
  }

  function applyParameter(choice, key, observed) {
    const { field } = choice;
    if (field.format === "text" && isDateValue(observed)) {
      dates.choose(key, observed, choice.saved, field.defaultDateFormat);
      picker.scrollTop = 0;
      dates.focus();
    } else if (field.format === "text") {
      applyText(choice, { key });
    } else if (field.type === "checkbox") {
      composer.choose(key, observed);
    } else {
      saveBinding(choice, { key });
    }
  }

  picker.querySelector(".dialog-head").append(
    iconButton("×", "Close picker", () => closePicker(true), { id: "closePick", title: "" })
  );

  return {
    open: openPicker,
    close: closePicker,
    refresh() {
      if (picker.open && activePick) {
        dates.refresh(lookup);
        fillTree(activePick);
        positionPicker();
      }
    }
  };
}
