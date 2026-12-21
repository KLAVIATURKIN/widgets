// Standalone browser test. The widget and editor never import this module.
import { createEventProfiles } from "../../../alerts/events.js";
import { createStage } from "../../../alerts/assets/render/stage.js";

const root = new URL("../../../alerts/", import.meta.url);
const output = document.querySelector("output");

function percentile95(samples) {
  samples.sort((a, b) => a - b);
  return samples[Math.ceil(samples.length * 0.95) - 1].toFixed(2);
}

function measure(stage, model, profile, packet) {
  const intervals = [];
  const draws = [];
  const start = performance.now();
  const duration = stage.configure(model.resolveAlert(profile, packet), true);
  const setup = performance.now() - start;
  return new Promise(resolve => {
    let first, previous;
    function tick(now) {
      first ??= now;
      if (previous !== undefined) {
        intervals.push(now - previous);
      }
      previous = now;
      const elapsed = now - first;
      if (elapsed < duration) {
        const before = performance.now();
        stage.draw(elapsed);
        draws.push(performance.now() - before);
        requestAnimationFrame(tick);
        return;
      }
      stage.hide();
      const fps = (1000 * intervals.length / elapsed).toFixed(1);
      const late = intervals.filter(ms => ms > 25).length;
      resolve(fps + " fps · " + percentile95(intervals) + " ms interval · " +
        percentile95(draws) + " ms draw · " + late + " gaps over 25 ms · " + setup.toFixed(1) + " ms setup");
    }
    requestAnimationFrame(tick);
  });
}

async function run() {
  const [html, schema] = await Promise.all([
    fetch(new URL("index.html", root)).then(response => response.text()),
    fetch(new URL("settings/settings.json", root)).then(response => response.json())
  ]);
  const template = document.createElement("template");
  template.innerHTML = html;
  const shell = template.content.querySelector(".shell");
  // Resolve the bundled avatar just as it would resolve on the overlay page.
  const stylesheet = document.querySelector("link[rel=stylesheet]");
  stylesheet.href = new URL("assets/styles/widget.css", root).href;
  const base = document.createElement("base");
  base.href = root.href;
  document.head.append(base);
  document.body.append(shell);
  const model = createEventProfiles(schema);
  const stage = createStage(shell, model);
  const profile = model.read(new URLSearchParams()).find(item => item.id === "raid");
  const packet = model.sample(profile);
  const results = ["Mean animation frame rate · 95th percentile interval and draw time"];
  for (const [label, overrides] of [
    ["Default", {}],
    ["Large", {
      "event-width": 920, "event-height": 210, "details-width": 1200, "details-height": 800,
      "profile-width": 620, "profile-height": 790, details: "4", wide: true, message: "Thanks!", radius: 48
    }],
    ["Long link", { "profile-url": "https://example.org/".padEnd(360, "a") }]
  ]) {
    output.textContent = [...results, "Running " + label + "…"].join("\n");
    // Use the same reveal for every run, even when the preset chooses randomly.
    const sample = { ...profile, values: { ...profile.values, qr: "wave", ...overrides } };
    results.push(label + " · " + await measure(stage, model, sample, packet));
  }
  output.textContent = results.join("\n");
}

run().catch(error => {
  output.textContent = "Could not run the benchmark. " + error.message;
});
