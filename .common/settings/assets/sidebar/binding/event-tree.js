import { button } from "../../ui/button/button.js";
import { bindingAllowed, validKey } from "../../../../runtime/config.js";
import { isDateValue } from "../../../../runtime/date.js";
import { el, fromMarkup } from "../../ui/dom.js";

const headMarkup = `
<div class="code-head"><span>JSON</span><span id="pickerSource"></span></div>
`;
const treeMarkup = '<div id="jsonTree" class="code-tree" aria-label="Event parameters"></div>';

// Render bounded, selectable JSON and offer compatible values as binding targets.
export function createEventTree() {
  const head = fromMarkup(headMarkup);
  const tree = fromMarkup(treeMarkup);

  function render({ field, packet, schemaVars, onPick }) {
    head.querySelector("#pickerSource").textContent = packet
      ? packet.source + " · " + packet.type
      : "No event received";
    tree.replaceChildren();
    function line(depth, text) {
      const row = el("div", { className: "json-line" });
      const code = el("span", { className: "json-indent", textContent: text });
      code.style.paddingInlineStart = depth * 2 + "ch";
      row.append(code);
      tree.append(row);
      return code;
    }
    function walk(node, depth, keys, prefix, suffix) {
      if (tree.childElementCount > 300) {
        return;
      }
      if (node !== null && typeof node === "object") {
        const array = Array.isArray(node);
        if (depth > 8) {
          line(depth, prefix + (array ? "[…]" : "{…}") + suffix);
          return;
        }
        line(depth, prefix + (array ? "[" : "{"));
        // A Streamer.bot lookup can append dates after dozens of trigger arguments.
        // Share the existing line budget across the tree instead of capping each object.
        const entries = Object.entries(node);
        for (const [index, [key, value]] of entries.entries()) {
          if (tree.childElementCount > 300) {
            line(depth + 1, "…");
            break;
          }
          walk(
            value,
            depth + 1,
            [...keys, key],
            array ? "" : JSON.stringify(key) + ": ",
            index < entries.length - 1 ? "," : ""
          );
        }
        line(depth, (array ? "]" : "}") + suffix);
      } else {
        const path = keys.join(".");
        const alias = Object.entries(schemaVars).find(([, v]) => v.path === path)?.[0];
        const key = alias ?? "event." + path;
        const safe = validKey(key) && !keys.some(part => part.includes("."));
        const date = isDateValue(node);
        const row = line(depth, "");
        const shown = (JSON.stringify(node) ?? "null").slice(0, 240);
        if (safe && bindingAllowed(field, node)) {
          const b = button(
            prefix + shown,
            (event) => {
              const selection = document.getSelection();
              if (
                event.detail &&
                selection &&
                !selection.isCollapsed &&
                selection.containsNode(b, true)
              ) {
                return;
              }
              onPick(key, node);
            },
            {
              title: "Use {" + key + "}",
              className: date ? "json-date" : "json-" + (typeof node === "boolean" ? "bool" : typeof node)
            }
          );
          b.addEventListener("pointerdown", (event) => {
            const selection = document.getSelection();
            if (event.button === 0 && !event.shiftKey && selection?.containsNode(b, true)) {
              selection.removeAllRanges();
            }
          });
          b.setAttribute("aria-label", "Use " + path + " as {" + key + "}");
          row.append(b);
        } else if (date) {
          row.append(el("span", { className: "json-date", textContent: prefix + shown }));
        } else {
          row.append(document.createTextNode(prefix + shown));
        }
        row.append(document.createTextNode(suffix));
      }
    }
    if (packet) {
      walk(packet.data, 0, [], "", "");
    } else {
      line(0, "No event data available.");
    }
  }

  return { head, tree, render };
}
