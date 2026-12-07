import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const publicRoot = new URL("../public/", import.meta.url);

for (const [path, moduleCount] of [["demo/index.html",2], ["demo/settings/index.html",2], ["shared/settings.html",3]]) {
  test(path + " uses static-server-compatible script and favicon URLs", async () => {
    const page = new URL(path, publicRoot);
    const html = await readFile(page, "utf8");
    assert.match(html, /<link rel="icon" href="data:,"/);
    const scripts = [...html.matchAll(/<script type="module" src="([^"]+)"/g)];
    assert.equal(scripts.length, 1);
    const seen = new Set();
    async function checkScript(url) {
      assert.equal(url.pathname.endsWith(".js"), true);
      if (seen.has(url.href)) return;
      seen.add(url.href);
      const code = await readFile(url, "utf8");
      for (const ref of code.matchAll(/^import .+ from ["']([^"']+)["']/gm)) {
        await checkScript(new URL(ref[1], url));
      }
    }
    await checkScript(new URL(scripts[0][1], page));
    assert.equal(seen.size, moduleCount);
  });
}
