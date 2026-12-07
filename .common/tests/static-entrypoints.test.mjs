import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
function physicalURL(url) {
  const relative = url.href.slice(root.href.length);
  return new URL(relative.replace(/^common\//, ".common/"), root);
}

for (const [path, moduleCount] of [["demo/index.html",2], ["demo/settings/index.html",2], [".common/settings/index.html",3]]) {
  test(path + " uses static-server-compatible script and favicon URLs", async () => {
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
      const target = physicalURL(url);
      if (seen.has(target.href)) return;
      seen.add(target.href);
      const code = await readFile(target, "utf8");
      for (const ref of [...code.matchAll(/^import .+ from ["']([^"']+)["']/gm), ...code.matchAll(imports)]) {
        await checkScript(new URL(ref[1], url));
      }
    }
    for (const ref of refs) await checkScript(new URL(ref[1], page));
    assert.equal(seen.size, moduleCount);
  });
}
