import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
function physicalURL(url) {
  const relative = url.href.slice(root.href.length);
  return new URL(relative.replace(/^common\//, ".common/"), root);
}

for (const [path, moduleCount] of [["demo/index.html",3], ["demo/settings/index.html",2], ["glowo/index.html",11], ["glowo/settings/index.html",2], [".common/settings/index.html",null]]) {
  test(path + " uses static-server-compatible script and favicon URLs", async () => {
    const browserSource = path === "demo/index.html" || path === "glowo/index.html";
    const page = new URL(path, root);
    const html = await readFile(page, "utf8");
    assert.match(html, /<link rel="icon" href="data:,"/);
    const imports = /\bimport\(["']([^"']+)["']\)/g;
    const refs = [...html.matchAll(/<script type="module" src="([^"]+)"/g), ...html.matchAll(imports)];
    assert.ok(refs.length);
    const seen = new Set();
    async function checkScript(url) {
      assert.ok(url.href.startsWith(root.href));
      assert.ok(url.pathname.endsWith(".js"));
      if (browserSource) {
        assert.doesNotMatch(url.pathname, /\/settings\//, "Browser Source code must stay independent of the editor");
      }
      const target = physicalURL(url);
      if (seen.has(target.href)) return;
      seen.add(target.href);
      const code = await readFile(target, "utf8");
      if (browserSource) {
        for (const [, ref] of code.matchAll(/\bfetch\(["']([^"']+)["']\)/g)) {
          const resource = new URL(ref, url);
          assert.equal(resource.href, new URL("./settings/settings.json", page).href,
            "Browser Sources may load their own schema, not shared editor data");
          await readFile(physicalURL(resource), "utf8");
        }
      }
      const workers = /new WorkerClass\(new URL\(["']([^"']+)["'], import\.meta\.url\)/g;
      for (const ref of [...code.matchAll(/^import .+ from ["']([^"']+)["']/gm), ...code.matchAll(imports), ...code.matchAll(workers)]) {
        await checkScript(new URL(ref[1], url));
      }
    }
    for (const ref of refs) await checkScript(new URL(ref[1], page));
    if (moduleCount !== null) assert.equal(seen.size, moduleCount);
    else for (const component of ["inputs/text-input", "inputs/boolean-input", "cards/setting-card", "view/left-side", "view/event-view"]) {
      assert.ok(seen.has(new URL(".common/settings/components/" + component + ".js", root).href), component);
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
    await checkStyle(new URL(prefix + "/settings/studio.css", root));
    for (const component of ["inputs/text-input", "inputs/boolean-input", "cards/setting-card", "view/left-side", "view/event-view"]) {
      assert.ok(seen.has(new URL(prefix + "/settings/components/" + component + ".css", root).href), component);
    }
  }
});
