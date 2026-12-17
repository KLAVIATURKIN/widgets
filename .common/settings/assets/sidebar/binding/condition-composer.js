import { unaryOperators } from "../../../../runtime/config.js";
import { submitButton } from "../../ui/button/button.js";
import { fromMarkup } from "../../ui/dom.js";

const markup = `
<form id="bindingModes" class="condition-composer" hidden>
  <label class="sr" for="bindingValue">Compare with</label>
  <input id="bindingValue" placeholder="Compare with…" autocomplete="off">
  <div class="composer-controls">
    <code id="bindingParameter">Choose a field in JSON</code>
    <label class="sr" for="bindingRule">Condition operator</label>
    <select id="bindingRule">
      <option value="equals">equals</option>
      <option value="equalsIgnoreCase">equalsIgnoreCase</option>
      <option value="contains">contains</option>
      <option value="containsIgnoreCase">containsIgnoreCase</option>
      <option value="isTrue">isTrue</option>
      <option value="isFalse">isFalse</option>
      <option value="ifEmpty">ifEmpty</option>
      <option value="ifNotEmpty">ifNotEmpty</option>
    </select>
  </div>
  <p class="form-error" id="bindingError" role="alert"></p>
</form>
`;

// Validate the comparison against the selected JSON value before storing a condition.
export function createConditionComposer({ onBinding, onResize }) {
  const element = fromMarkup(markup);
  element.querySelector(".composer-controls").append(
    submitButton("Apply", { id: "applyCondition", disabled: true })
  );
  const $ = (id) => element.querySelector("#" + id);
  const unary = op => unaryOperators.has(op);
  const booleanRule = op => op === "isTrue" || op === "isFalse";
  let selected;
  function syncComposer() {
    const b = selected,
      op = $("bindingRule").value;
    $("bindingParameter").textContent = b ? "{" + b.key + "}" : "Choose a field in JSON";
    $("bindingValue").hidden = unary(op);
    $("applyCondition").disabled = !b || (!unary(op) && $("bindingValue").value === "");
  }
  $("bindingValue").addEventListener("input", () => {
    $("bindingError").textContent = "";
    syncComposer();
  });
  $("bindingRule").addEventListener("change", () => {
    $("bindingError").textContent = "";
    syncComposer();
    onResize();
  });
  element.addEventListener("submit", (event) => {
    event.preventDefault();
    const picked = selected;
    if (!picked || element.hidden) {
      return;
    }
    const op = $("bindingRule").value;
    let value = $("bindingValue").value;
    if (booleanRule(op) && typeof picked.observed !== "boolean") {
      $("bindingError").textContent = "Pick a boolean field for this condition.";
      return;
    }
    if (!unary(op) && op !== "equals" && typeof picked.observed !== "string") {
      $("bindingError").textContent = "Pick a text field for this condition.";
      return;
    }
    if (op === "equals" && typeof picked.observed === "number") {
      if (!value.trim() || !Number.isFinite(Number(value))) {
        $("bindingError").textContent = "Enter a number to compare.";
        return;
      }
      value = Number(value);
    } else if (op === "equals" && typeof picked.observed === "boolean") {
      if (!["true", "false"].includes(value.trim().toLowerCase())) {
        $("bindingError").textContent = "Enter true or false.";
        return;
      }
      value = value.trim().toLowerCase() === "true";
    }
    if (!unary(op) && value === "") {
      return;
    }
    onBinding({ key: picked.key, op, ...(unary(op) ? {} : { value }) });
  });

  function reset(visible, saved, defaultOp = "isTrue") {
    element.hidden = !visible;
    selected = saved ? { key: saved.key, observed: saved.value ?? true } : undefined;
    $("bindingRule").value = saved?.op ?? (saved?.equals === false ? "isFalse" : defaultOp);
    $("bindingValue").value = saved?.value ?? "";
    $("bindingError").textContent = "";
    syncComposer();
  }

  function choose(key, observed) {
    selected = { key, observed };
    $("bindingError").textContent = "";
    if (booleanRule($("bindingRule").value) && typeof observed !== "boolean") {
      $("bindingRule").value = observed === null ? "ifEmpty" : "equals";
    }
    syncComposer();
    onResize();
    if (booleanRule($("bindingRule").value)) {
      onBinding({ key, op: $("bindingRule").value });
    } else if (unary($("bindingRule").value)) {
      $("applyCondition").focus();
    } else {
      $("bindingValue").focus();
    }
  }

  return { element, reset, choose };
}
