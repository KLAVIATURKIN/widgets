import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";

const root = new URL("../../../", import.meta.url);
function physicalURL(url) {
  const relative = url.href.slice(root.href.length);
  return new URL(relative.replace(/^common\//, ".common/"), root);
}

for (const path of [
  "demo/index.html",
  "demo/settings/index.html",
  "glowo/index.html",
  "glowo/settings/index.html",
  "alerts/index.html",
  "alerts/settings/index.html",
  ".common/settings/assets/editor/index.html"
]) {
  test(path + " uses static-server-compatible script and favicon URLs", async () => {
    const browserSource = ["demo/index.html", "glowo/index.html", "alerts/index.html"].includes(path);
    const page = new URL(path, root);
    const html = await readFile(page, "utf8");
    assert.match(html, /<link rel="icon" href="data:,"/);
    const imports = /\bimport\(["']([^"']+)["']\)/g;
    const staticImports = /^\s*import\s+(?:\{[^}]*\}|[^;\n]+)\s+from ["']([^"']+)["']/gm;
    const refs = [
      ...html.matchAll(/<script type="module" src="([^"]+)"/g),
      ...html.matchAll(staticImports),
      ...html.matchAll(imports)
    ];
    assert.ok(refs.length);
    const seen = new Set();
    const loading = new Set();
    async function checkScript(url) {
      assert.ok(url.href.startsWith(root.href));
      assert.ok(url.pathname.endsWith(".js"));
      if (browserSource) {
        assert.doesNotMatch(
          url.pathname,
          /\/settings\//,
          "Browser Source code must stay independent of the editor"
        );
      }
      const target = physicalURL(url);
      if (!browserSource) {
        assert.ok(!loading.has(target.href), "Editor import cycle at " + target.pathname);
      }
      if (seen.has(target.href)) return;
      loading.add(target.href);
      seen.add(target.href);
      const code = await readFile(target, "utf8");
      if (browserSource) {
        for (const [, ref] of code.matchAll(/\bfetch\(["']([^"']+)["']\)/g)) {
          const resource = new URL(ref, url);
          assert.equal(
            resource.href,
            new URL("./settings/settings.json", page).href,
            "Browser Sources may load their own schema, not shared editor data"
          );
          await readFile(physicalURL(resource), "utf8");
        }
      }
      const workers = /new WorkerClass\(new URL\(["']([^"']+)["'], import\.meta\.url\)/g;
      for (const ref of [
        ...code.matchAll(staticImports),
        ...code.matchAll(imports),
        ...code.matchAll(workers)
      ]) {
        await checkScript(new URL(ref[1], url));
      }
      loading.delete(target.href);
    }
    for (const ref of refs) await checkScript(new URL(ref[1], page));
    if (path === "glowo/index.html" || path === "alerts/index.html") {
      const assets = new URL("assets/", page);
      const files = await readdir(assets, { recursive: true });
      const scripts = files.filter((file) => file.endsWith(".js"));
      const expected = new Set([
        new URL("index.js", page).href,
        ...(path === "alerts/index.html" ? [new URL("events.js", page).href] : []),
        new URL(".common/runtime/preview.js", root).href,
        new URL(".common/runtime/profiles.js", root).href,
        new URL(".common/runtime/streamer-bot.js", root).href,
        new URL(".common/runtime/config.js", root).href,
        new URL(".common/runtime/date.js", root).href,
        ...scripts.map((file) => new URL(file, assets).href)
      ]);
      assert.deepEqual(
        seen,
        expected,
        "The entry point must reach every runtime module, including the worker"
      );
    } else if (!browserSource) {
      if (path.startsWith(".common/")) {
        assert.deepEqual(
          refs.map((ref) => ref[1]),
          ["../../settings.js"]
        );
        assert.match(html, /href="\.\.\/\.\.\/settings\.css"/);
        assert.match(html, /await startEditor\(\);/);
      } else {
        assert.deepEqual(
          refs.map((ref) => ref[1]),
          ["../../.common/settings/settings.js", "../../common/settings/settings.js"]
        );
        assert.match(html, /startSettings\(\);/);
      }
      const folder = new URL(".common/settings/", root);
      const files = await readdir(folder, { recursive: true });
      const scripts = files.filter((file) => file.endsWith(".js"));
      const expected = new Set([
        new URL(".common/runtime/config.js", root).href,
        new URL(".common/runtime/date.js", root).href,
        ...scripts.map((file) => new URL(file, folder).href)
      ]);
      assert.deepEqual(seen, expected, "The editor entry point must reach every editor module");
    } else {
      assert.ok(seen.has(new URL(".common/runtime/preview.js", root).href));
      assert.ok(seen.has(new URL(".common/runtime/date.js", root).href));
      assert.equal(seen.size, 5);
    }
  });
}

test("the shared editor loads component CSS through both static URL mappings", async () => {
  for (const prefix of [".common", "common"]) {
    const seen = new Set();
    async function checkStyle(url) {
      assert.ok(url.href.startsWith(root.href));
      assert.ok(url.pathname.endsWith(".css"));
      assert.ok(!seen.has(url.href), "Stylesheet imported more than once: " + url.pathname);
      seen.add(url.href);
      const css = await readFile(physicalURL(url), "utf8");
      for (const [, ref] of css.matchAll(/^@import "([^"]+)";/gm)) await checkStyle(new URL(ref, url));
    }
    await checkStyle(new URL(prefix + "/settings/settings.css", root));
    const files = await readdir(new URL(".common/settings/", root), { recursive: true });
    const styles = files.filter((file) => file.endsWith(".css") && !file.endsWith("/launcher.css"));
    const expected = new Set(styles.map((file) => new URL(prefix + "/settings/" + file, root).href));
    assert.deepEqual(seen, expected, "The shared stylesheet must reach every editor style");
  }
});

test("settings exposes only the two public files and keeps button construction in the shared UI", async () => {
  const folder = new URL(".common/settings/", root);
  assert.deepEqual((await readdir(folder)).sort(), ["assets", "settings.css", "settings.js"]);
  const files = await readdir(folder, { recursive: true });
  for (const file of files.filter((name) => name.endsWith(".js"))) {
    if (file.startsWith("assets/ui/button/")) continue;
    const source = await readFile(new URL(file, folder), "utf8");
    assert.doesNotMatch(source, /<button\b|(?:createElement|el)\(["']button["']/, file);
  }
  const launcher = await readFile(new URL("settings.js", folder), "utf8");
  assert.match(launcher, /export function startSettings\(\)/);
  assert.match(launcher, /assets\/editor\/launcher\.css/);
  await readFile(new URL("assets/editor/launcher.css", folder));
  assert.match(launcher, /assets\/editor\/index\.html/);
});
