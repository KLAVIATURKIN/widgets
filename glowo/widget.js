import { createEventProfiles } from "./events.js";
import { paintGlow } from "./glow-field.js";

const canvas = document.querySelector("#glow");
const layer = document.querySelector("#effect");
const dimming = document.querySelector("#dimming");
const preview = new URLSearchParams(location.search).get("preview") === "1" && parent !== window;

try {
  const { connectionFields, decode, connect } =
    await import("../.common/runtime/config.js").catch(() => import("../common/runtime/config.js"));
  const response = await fetch("./settings/settings.json");
  if (!response.ok) throw new Error("Missing glowo settings");
  const schema = await response.json();
  const model = createEventProfiles(schema);
  const params = new URLSearchParams(location.search);
  let profiles = model.read(params), current, effect, previousStyle;
  let stopConnection, previewMode, shownProfile, highlight;

  function draw(style, force = false) {
    if (!force && previousStyle?.color === style.color && previousStyle.depth === style.depth && previousStyle.brightness === style.brightness) return;
    paintGlow(canvas, style);
    previousStyle = style;
  }
  function updateHighlight() {
    layer.dataset.highlight = highlight?.profileId === shownProfile ? highlight?.target ?? "" : "";
  }
  function show(profile, packet, still = false) {
    current = model.resolve(profile, packet);
    shownProfile = profile.id;
    dimming.hidden = !current.dimming || current["dimming-opacity"] === 0;
    dimming.style.backgroundColor = current["dimming-color"];
    dimming.style.opacity = current["dimming-opacity"] / 100;
    updateHighlight();
    draw(current);
    if (still) { layer.style.opacity = "1"; return; }
    const startOpacity = Number(getComputedStyle(layer).opacity);
    effect?.cancel();
    const duration = current.duration * 1000;
    const attack = Math.min(220, duration * 0.25), release = Math.min(440, duration * 0.35);
    effect = layer.animate([
      { opacity:startOpacity, offset:0, easing:"ease-out" },
      { opacity:1, offset:attack / duration },
      { opacity:1, offset:1 - release / duration, easing:"ease-in" },
      { opacity:0, offset:1 }
    ], { duration });
  }

  addEventListener("resize", () => { if (current) draw(current, true); });
  if (preview) {
    show(profiles[0], undefined, true);
    addEventListener("message", event => {
      if (event.origin !== location.origin || event.source !== parent || event.data?.channel !== "signal-preview") return;
      if (event.data.kind === "highlight") {
        highlight = event.data;
        updateHighlight();
        return;
      }
      if (event.data.kind !== "configure") return;
      const { mode, trigger, query, profileId, packet } = event.data;
      if (mode !== previewMode) {
        effect?.cancel();
        layer.style.opacity = "";
        previewMode = mode;
      }
      profiles = model.read(new URLSearchParams(query));
      const profile = profiles.find(candidate => candidate.id === profileId) ?? profiles[0];
      if (mode !== "dynamic") show(profile, packet, true);
      else if (trigger && profile?.enabled) show(profile, packet);
    });
    parent.postMessage({ channel:"signal-preview", kind:"ready" }, location.origin);
  } else {
    const { host, port, source } = decode(connectionFields, params).values;
    function open() {
      if (stopConnection) return;
      stopConnection = connect({
        host, port, source, protocol:model.protocol, onStatus() {},
        onPacket(packet) {
          const profile = model.match(profiles, packet);
          if (profile?.enabled) show(profile, packet);
        }
      });
    }
    addEventListener("pagehide", () => {
      stopConnection?.();
      stopConnection = undefined;
    });
    addEventListener("pageshow", open);
    open();
  }
} catch (error) {
  console.error(error);
}
