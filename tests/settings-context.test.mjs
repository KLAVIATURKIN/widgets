import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { editorFor, resourcesFor } from "../public/shared/settings-context.js";

test("one launcher opens the shared editor under a Streamer.bot mapping", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  const editor = editorFor(base + "demo/settings/index.html?message=Hi%20OBS", base + "shared/settings.html");
  assert.equal(editor.pathname, "/widgets/shared/settings.html");
  assert.equal(editor.searchParams.get("widget"), "demo");
  assert.equal(editor.searchParams.get("message"), "Hi OBS");
  const ctx = resourcesFor(editor);
  assert.equal(ctx.schema.href, base + "demo/settings/settings.json");
  assert.equal(ctx.widget.href, base + "demo/index.html");
});

test("the same shared editor reads resources from a different widget folder", () => {
  const base = "http://127.0.0.1:7474/";
  const editor = editorFor(base + "glow-widget/settings/?widget=other", base + "shared/settings.html");
  assert.equal(editor.searchParams.get("widget"), "glow-widget");
  assert.equal(resourcesFor(editor).schema.href, base + "glow-widget/settings/settings.json");
});

test("widget selection cannot point outside the intended static folder", () => {
  const base = "http://127.0.0.1:7474/widgets/";
  for (const slug of [null, "../private", "demo/settings", "https://example.com/demo", "shared"]) {
    const url = new URL(base + "shared/settings.html");
    if (slug !== null) url.searchParams.set("widget", slug);
    assert.throws(() => resourcesFor(url), /Invalid widget folder/);
  }
  assert.throws(() => editorFor(base + "demo/settings/", "http://example.com/shared/settings.html"), /beside/);
  assert.throws(() => editorFor(base + "demo/other/index.html", base + "shared/settings.html"), /beside/);
});

test("widget shell contains only the shared approach; editor controls have one source", async () => {
  const paths = ["demo/settings/index.html","shared/settings.html"];
  const [shell,editor] = await Promise.all(paths.map(p=>readFile(new URL("../public/" + p, import.meta.url), "utf8")));
  assert.match(shell, /settings-loader\.js/);
  assert.doesNotMatch(shell, /id="form"|id="bindingModes"|id="widgetName"/);
  assert.match(editor, /id="form"/);
  assert.match(editor, /id="bindingModes"/);
});
