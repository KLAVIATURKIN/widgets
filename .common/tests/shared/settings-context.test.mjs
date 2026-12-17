import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { editorFor, resourcesFor } from "../../settings/assets/model/resources.js";

test("one launcher opens the shared editor under a Streamer.bot mapping", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  const editor = editorFor(
    base + "demo/settings/index.html?message=Hi%20OBS",
    base + ".common/settings/assets/editor/index.html"
  );
  assert.equal(editor.pathname, "/widgets/.common/settings/assets/editor/index.html");
  assert.equal(editor.searchParams.get("widget"), "demo");
  assert.equal(editor.searchParams.get("message"), "Hi OBS");
  const ctx = resourcesFor(editor);
  assert.equal(ctx.schema.href, base + "demo/settings/settings.json");
  assert.equal(ctx.widget.href, base + "demo/index.html");
});

test("the same shared editor reads resources from a different widget folder", () => {
  const base = "http://127.0.0.1:7474/";
  const editor = editorFor(
    base + "glow-widget/settings/?widget=other",
    base + ".common/settings/assets/editor/index.html"
  );
  assert.equal(editor.searchParams.get("widget"), "glow-widget");
  assert.equal(resourcesFor(editor).schema.href, base + "glow-widget/settings/settings.json");
});

test("widget selection cannot point outside the intended static folder", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  for (const slug of [
    null,
    "../private",
    "demo/settings",
    "https://example.com/demo",
    "shared",
    "common"
  ]) {
    const url = new URL(base + ".common/settings/assets/editor/index.html");
    if (slug !== null) url.searchParams.set("widget", slug);
    assert.throws(() => resourcesFor(url), /Invalid widget folder/);
  }
  assert.throws(
    () =>
      editorFor(base + "demo/settings/", "http://example.com/.common/settings/assets/editor/index.html"),
    /beside/
  );
  assert.throws(
    () => editorFor(base + "demo/other/index.html", base + ".common/settings/assets/editor/index.html"),
    /beside/
  );
});

test("widget shell contains only the shared approach; editor controls have one source", async () => {
  const paths = [
    "demo/settings/index.html",
    ".common/settings/assets/editor/index.html",
    ".common/settings/assets/sidebar/sidebar.js",
    ".common/settings/assets/sidebar/binding/condition-composer.js"
  ];
  const [shell, editor, sidebar, condition] = await Promise.all(
    paths.map((p) => readFile(new URL("../../../" + p, import.meta.url), "utf8"))
  );
  assert.match(shell, /startSettings\(\);/);
  assert.doesNotMatch(shell + editor, /id="form"|id="bindingModes"|id="widgetName"/);
  assert.match(editor, /class="workbench"/);
  assert.match(sidebar, /id="form"/);
  assert.match(condition, /id="bindingModes"/);
});

test("the common HTTP alias works without exposing the dot-prefixed URL", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  const editor = editorFor(
    base + "demo/settings/index.html",
    base + "common/settings/assets/editor/index.html"
  );
  assert.equal(editor.pathname, "/widgets/common/settings/assets/editor/index.html");
  assert.equal(resourcesFor(editor).schema.href, base + "demo/settings/settings.json");
  assert.equal(resourcesFor(editor).widget.href, base + "demo/index.html");
});

test("settings.json holds the full pretty-printed schema for each widget", async () => {
  for (const widget of ["demo", "glowo", "alerts"]) {
    const path = new URL("../../../" + widget + "/settings/settings.json", import.meta.url);
    const raw = await readFile(path, "utf8");
    const schema = JSON.parse(raw);
    assert.ok(schema.name);
    assert.ok(schema.groups.length > 0);
    assert.equal(raw, JSON.stringify(schema, null, 2) + "\n");
    assert.equal(schema.schema, undefined);
    assert.equal(schema.eventModule, undefined);
    const events = widget === "glowo" ? "assets/events/profiles.js" : "events.js";
    for (const alias of [".common", "common"]) {
      const ctx = resourcesFor(
        "http://127.0.0.1:7474/widgets/" + alias + "/settings/assets/editor/index.html?widget=" + widget
      );
      assert.equal(ctx.eventModule.pathname, "/widgets/" + widget + "/" + events);
      await readFile(new URL("../../../" + widget + "/" + events, import.meta.url), "utf8");
    }
  }
});
