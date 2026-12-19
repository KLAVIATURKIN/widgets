import test from "node:test";
import assert from "node:assert/strict";
import { renderEventJSON } from "../../settings/assets/sidebar/event-json.js";

// Only text nodes, fragments and class names are needed to compare both views.
function view(t) {
  const previous = globalThis.document;
  t.after(() => {
    if (previous === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = previous;
    }
  });
  const node = () => ({
    children: [],
    append(...items) {
      this.children.push(...items);
    },
    replaceChildren(fragment) {
      this.children = fragment.children;
    }
  });
  globalThis.document = { createDocumentFragment: node, createElement: node };
  return node();
}

function text(item) {
  if (typeof item === "string") {
    return item;
  }
  return item.textContent ?? item.children.map(text).join("");
}

test("the inspector and picker use the same value types and escape event text as JSON", t => {
  const container = view(t);
  const event = {
    args: {
      "key with \"quotes\"": "<b>line\nnext</b>",
      createdAt: "2025-02-29", other: "2026-12-16T22:17:15.766979+01:00",
      values: [0, false, null, "true", {}, []]
    }
  };
  renderEventJSON(container, event);
  assert.equal(text(container), JSON.stringify(event, null, 2));
  const spans = container.children.filter(child => child.className);
  assert.deepEqual(spans.map(span => span.title), ["string", "string", "date", "number", "boolean", "null", "string"]);
  const paths = [];
  renderEventJSON(container, event, (keys, value, label) => {
    paths.push(keys.join("."));
    // Only numbers are clickable here. Other types should still be highlighted.
    return typeof value === "number" ? { textContent: label } : undefined;
  });
  const targets = container.children.flatMap(row => row.children).filter(child => child.className);
  assert.deepEqual(targets.map(target => target.className), spans.map(span => span.className));
  assert.deepEqual(targets.map(text), spans.map(text));
  assert.equal(paths[3], "args.values.0");
  assert.equal(paths[5], "args.values.2");
});

test("the inspector preserves long values and every field beyond the picker budget", t => {
  const container = view(t);
  const event = { message: "x".repeat(900), values: Array(350).fill(1), last: "2023-02-04T18:33:04Z" };
  renderEventJSON(container, event, () => undefined);
  assert.match(text(container), /…/);
  assert.doesNotMatch(text(container), /last|x{250}/);
  renderEventJSON(container, event);
  assert.equal(text(container), JSON.stringify(event, null, 2));
  assert.equal(container.children.find(child => child.title === "date").className, "json-date");
  renderEventJSON(container, undefined);
  assert.equal(text(container), "");
});

test("deep arrays stay copyable in the inspector and bounded in the picker", t => {
  const container = view(t);
  const input = "[".repeat(5000) + "false" + "]".repeat(5000);
  const array = JSON.parse(input);
  renderEventJSON(container, array);
  assert.equal(text(container).replace(/\s/g, ""), input);
  renderEventJSON(container, array, () => undefined);
  assert.ok(container.children.length < 25);
  assert.match(text(container), /\[…\]/);
});
