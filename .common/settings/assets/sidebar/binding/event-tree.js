import { bindingAllowed, validKey } from "../../../../runtime/config.js";
import { button } from "../../ui/button/button.js";
import { fromMarkup } from "../../ui/dom.js";
import { renderEventJSON } from "../event-json.js";

const headMarkup = `
<div class="code-head"><span>JSON</span><span id="pickerSource"></span></div>
`;
const treeMarkup = '<div id="jsonTree" class="event-json code-tree" aria-label="Event parameters"></div>';

// Allow copying a selection without also choosing the binding under the pointer.
function parameterButton(path, key, value, text, onPick) {
  const control = button(text, event => {
    const selection = document.getSelection();
    if (event.detail && selection && !selection.isCollapsed && selection.containsNode(control, true)) {
      return;
    }
    onPick(key, value);
  }, { title: "Use {" + key + "}" });
  control.addEventListener("pointerdown", event => {
    const selection = document.getSelection();
    if (event.button === 0 && !event.shiftKey && selection?.containsNode(control, true)) {
      selection.removeAllRanges();
    }
  });
  control.setAttribute("aria-label", "Use " + path + " as {" + key + "}");
  return control;
}

export function createEventTree() {
  const head = fromMarkup(headMarkup);
  const tree = fromMarkup(treeMarkup);

  function render({ field, packet, schemaVars, onPick }) {
    head.querySelector("#pickerSource").textContent = packet
      ? packet.source + " · " + packet.type
      : "No event received";
    const aliases = Object.entries(schemaVars);
    renderEventJSON(tree, packet?.data, (keys, value, text) => {
      if (!bindingAllowed(field, value) || keys.some(part => part.includes("."))) {
        return;
      }
      const path = keys.join(".");
      const alias = aliases.find(([, variable]) => variable.path === path)?.[0];
      const key = alias ?? "event." + path;
      if (validKey(key)) {
        return parameterButton(path, key, value, text, onPick);
      }
    });
  }

  return { head, tree, render };
}
