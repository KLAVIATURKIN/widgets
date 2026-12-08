import { paintGlow } from "./glow-field.js";

const canvas = document.querySelector("#glow");
const preview = new URLSearchParams(location.search).get("preview") === "1" && parent !== window;

try {
  const { flatten, settingsGroups, decode, connect } =
    await import("../.common/settings/config.js").catch(() => import("../common/settings/config.js"));
  const { createEventProfiles } =
    await import("../.common/settings/event-profiles.js").catch(() => import("../common/settings/event-profiles.js"));
  const response = await fetch("./settings/settings.json");
  if (!response.ok) throw new Error("Missing glowo settings");
  const schema = await response.json();
  const model = createEventProfiles(schema);
  const params = new URLSearchParams(location.search);
  let profiles = model.read(params), current, effect, previousStyle;
  let stopConnection;

  function draw(style, force = false) {
    if (!force && previousStyle?.color === style.color && previousStyle.depth === style.depth && previousStyle.brightness === style.brightness) return;
    paintGlow(canvas, style);
    previousStyle = style;
  }
  function show(profile, packet) {
    current = model.resolve(profile, packet);
    draw(current);
    if (preview) { canvas.style.opacity = "1"; return; }
    const startOpacity = Number(getComputedStyle(canvas).opacity);
    effect?.cancel();
    const duration = current.duration * 1000;
    const attack = Math.min(220, duration * 0.25), release = Math.min(440, duration * 0.35);
    effect = canvas.animate([
      { opacity:startOpacity, offset:0, easing:"ease-out" },
      { opacity:1, offset:attack / duration },
      { opacity:1, offset:1 - release / duration, easing:"ease-in" },
      { opacity:0, offset:1 }
    ], { duration });
  }

  addEventListener("resize", () => { if (current) draw(current, true); });
  if (preview) {
    show(profiles[0]);
    addEventListener("message", event => {
      if (event.origin !== location.origin || event.source !== parent || event.data?.channel !== "signal-preview" ||
          event.data.kind !== "configure") return;
      profiles = model.read(new URLSearchParams(event.data.query));
      const profile = profiles.find(candidate => candidate.id === event.data.profileId) ?? profiles[0];
      show(profile, event.data.packet);
    });
    parent.postMessage({ channel:"signal-preview", kind:"ready" }, location.origin);
  } else {
    const { host, port, source } = decode(flatten(settingsGroups(schema)), params).values;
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
