import { isDateValue } from "../../../runtime/date.js";
import { el } from "../ui/dom.js";

function valueType(value) {
  if (value === null) {
    return "null";
  }
  return isDateValue(value) ? "date" : typeof value;
}

// Both views use the original JSON values. Only the picker creates interactive targets
// and limits the tree. The inspector keeps whitespace and full values for copying.
export function renderEventJSON(container, data, createTarget) {
  const output = document.createDocumentFragment();
  const parents = [];
  let lines = 0;

  function line(content, suffix = "") {
    const indent = "  ".repeat(Math.min(parents.length, 32));
    if (createTarget) {
      const row = el("div", { className: "json-line" });
      row.append(indent, content, suffix);
      output.append(row);
    } else {
      output.append((lines ? "\n" : "") + indent, content, suffix);
    }
    lines++;
  }

  function visit(value, prefix, suffix) {
    if (value === null || typeof value !== "object") {
      const type = valueType(value);
      const raw = JSON.stringify(value) ?? "null";
      const text = prefix + (createTarget && raw.length > 240 ? raw.slice(0, 239) + "…" : raw);
      const control = createTarget?.(parents.map(parent => parent.key), value, text);
      const target = control ?? el("span", { textContent: text, title: type });
      target.className = "json-" + type;
      line(target, suffix);
      return;
    }

    const array = Array.isArray(value);
    const open = array ? "[" : "{";
    const close = array ? "]" : "}";
    if (createTarget && parents.length > 8) {
      line(prefix + open + "…" + close, suffix);
      return;
    }
    const entries = Object.entries(value);
    if (!entries.length) {
      line(prefix + open + close, suffix);
      return;
    }
    line(prefix + open);
    parents.push({ array, entries, index: 0, close: close + suffix });
  }

  if (data !== undefined) {
    visit(data, "", "");
  } else if (createTarget) {
    line("No event data available.");
  }

  // Traverse deep events without recursion or a separate copy of every path.
  while (parents.length) {
    const parent = parents.at(-1);
    if (parent.index === parent.entries.length || (createTarget && lines >= 300)) {
      if (parent.index < parent.entries.length) {
        line("…");
      }
      parents.pop();
      line(parent.close);
      continue;
    }
    const [key, child] = parent.entries[parent.index++];
    parent.key = key;
    const label = parent.array ? "" : JSON.stringify(key) + ": ";
    visit(child, label, parent.index < parent.entries.length ? "," : "");
  }
  container.replaceChildren(output);
}
