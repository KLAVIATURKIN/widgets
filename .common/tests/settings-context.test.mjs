import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { editorFor, readEditorSchema, resourcesFor, widgetFile } from "../settings/settings-context.js";

test("one launcher opens the shared editor under a Streamer.bot mapping", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  const editor = editorFor(base + "demo/settings/index.html?message=Hi%20OBS", base + ".common/settings/index.html");
  assert.equal(editor.pathname, "/widgets/.common/settings/index.html");
  assert.equal(editor.searchParams.get("widget"), "demo");
  assert.equal(editor.searchParams.get("message"), "Hi OBS");
  const ctx = resourcesFor(editor);
  assert.equal(ctx.schema.href, base + "demo/settings/settings.json");
  assert.equal(ctx.widget.href, base + "demo/index.html");
});

test("the same shared editor reads resources from a different widget folder", () => {
  const base = "http://127.0.0.1:7474/";
  const editor = editorFor(base + "glow-widget/settings/?widget=other", base + ".common/settings/index.html");
  assert.equal(editor.searchParams.get("widget"), "glow-widget");
  assert.equal(resourcesFor(editor).schema.href, base + "glow-widget/settings/settings.json");
});

test("widget selection cannot point outside the intended static folder", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  for (const slug of [null, "../private", "demo/settings", "https://example.com/demo", "shared", "common"]) {
    const url = new URL(base + ".common/settings/index.html");
    if (slug !== null) url.searchParams.set("widget", slug);
    assert.throws(() => resourcesFor(url), /Invalid widget folder/);
  }
  assert.throws(() => editorFor(base + "demo/settings/", "http://example.com/.common/settings/index.html"), /beside/);
  assert.throws(() => editorFor(base + "demo/other/index.html", base + ".common/settings/index.html"), /beside/);
});

test("widget shell contains only the shared approach; editor controls have one source", async () => {
  const paths = ["demo/settings/index.html", ".common/settings/index.html", ".common/settings/components/view/left-side.js", ".common/settings/components/view/condition-composer.js"];
  const [shell,editor,sidebar,condition] = await Promise.all(paths.map(p=>readFile(new URL("../../" + p, import.meta.url), "utf8")));
  assert.match(shell, /settings-loader\.js/);
  assert.doesNotMatch(shell + editor, /id="form"|id="bindingModes"|id="widgetName"/);
  assert.match(editor, /class="workbench"/);
  assert.match(sidebar, /id="form"/);
  assert.match(condition, /id="bindingModes"/);
});

test("the common HTTP alias works without exposing the dot-prefixed URL", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  const editor = editorFor(base + "demo/settings/index.html", base + "common/settings/index.html");
  assert.equal(editor.pathname, "/widgets/common/settings/index.html");
  assert.equal(resourcesFor(editor).schema.href, base + "demo/settings/settings.json");
  assert.equal(resourcesFor(editor).widget.href, base + "demo/index.html");
});


test("the editor can compose a widget-owned schema without loading outside the widget", async () => {
  const ctx = resourcesFor("http://127.0.0.1:7474/widgets/common/settings/index.html?widget=glowo");
  const fetchFile = async url => ({
    ok:true, json:async () => url.href === ctx.schema.href
      ? { schema:"widget.json", eventModule:"event-profiles.js" }
      : { name:"glowo", groups:[] }
  });
  assert.equal((await readEditorSchema(ctx, fetchFile)).name, "glowo");
  assert.equal(widgetFile(ctx.widget, "event-profiles.js", "js").pathname, "/widgets/glowo/event-profiles.js");
  for (const bad of ["../event-profiles.js", "/other/events.js", "https://example.com/events.js", "events.json", "events.js?x=1"]) {
    assert.throws(() => widgetFile(ctx.widget, bad, "js"), /Invalid widget file/);
  }
  await assert.rejects(readEditorSchema(ctx, async () => ({
    ok:true, json:async () => ({ schema:"../widget.json" })
  })), /Invalid widget file/);
});
