import { createEventProfiles } from "./events.js";
import { paintGlow } from "./glow-field.js";
import { createMotionRenderer, randomizeMotionStarts } from "./glow-motion.js";
import { createWaveGeometry, entranceTiming, waveDimmingMask } from "./entrance.js";

const canvas = document.querySelector("#glow");
const motionCanvas = document.querySelector("#motion");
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
  let motion, animationFrame, startedAt, stillFrame, lastFrame;
  let starts, waveDuration, waveGeometry;

  function stopMotion() {
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
    motionCanvas.hidden = true;
    dimming.style.maskImage = "";
  }
  function drawMotion(now) {
    const seconds = Math.max(0, now - startedAt) / 1000;
    const entering = seconds < waveDuration;
    if ((!motion && !entering) || (!stillFrame && seconds >= current.duration) ||
        (!current.effects.length && !entering)) {
      stopMotion();
      return;
    }
    if (!dimming.hidden && waveGeometry && (entering || dimming.style.maskImage)) {
      dimming.style.maskImage = waveDimmingMask(waveGeometry, seconds / waveDuration);
    }
    if (motion && (entering || now - lastFrame >= 1000 / 30 - 2 || stillFrame)) {
      motion(seconds, stillFrame);
      lastFrame = now;
    }
    if (!stillFrame) animationFrame = requestAnimationFrame(drawMotion);
  }
  function refreshMotion(force = false) {
    const { width, height } = layer.getBoundingClientRect();
    waveGeometry = waveDuration && createWaveGeometry(width, height, current["entrance-origin"], current.depth);
    motionCanvas.hidden = false;
    motion = createMotionRenderer(motionCanvas, current, { starts, waveDuration, waveGeometry });
    motionCanvas.hidden = !motion;
    if (!force) startedAt = performance.now();
    lastFrame = -Infinity;
    drawMotion(force ? performance.now() : startedAt);
  }

  function draw(style, force = false) {
    if (!force && previousStyle?.color === style.color && previousStyle.depth === style.depth && previousStyle.brightness === style.brightness) return;
    paintGlow(canvas, style);
    previousStyle = style;
  }
  function updateHighlight() {
    layer.dataset.highlight = highlight?.profileId === shownProfile ? highlight?.target ?? "" : "";
  }
  function show(profile, packet, still = false) {
    stopMotion();
    const startOpacity = Number(getComputedStyle(layer).opacity);
    effect?.cancel();
    current = model.resolve(profile, packet);
    stillFrame = still;
    layer.dataset.glowing = String(current.brightness > 0);
    shownProfile = profile.id;
    dimming.hidden = !current.dimming || current["dimming-opacity"] === 0;
    dimming.style.backgroundColor = current["dimming-color"];
    dimming.style.opacity = current["dimming-opacity"] / 100;
    updateHighlight();
    draw(current);
    const duration = current.duration * 1000;
    const wave = !still && current.entrance === "wave";
    const speed = current[wave ? "entrance-wave-speed" : "entrance-fade-speed"];
    const { attack, release } = entranceTiming(duration, speed);
    starts = still ? [] : randomizeMotionStarts(current.effects);
    waveDuration = wave ? attack / 1000 : 0;
    refreshMotion();
    layer.style.opacity = still ? "1" : "";
    if (still) return;
    effect = layer.animate([
      { opacity:wave ? 1 : startOpacity, offset:0, easing:"ease-out" },
      { opacity:1, offset:attack / duration },
      { opacity:1, offset:1 - release / duration, easing:"ease-in" },
      { opacity:0, offset:1 }
    ], { duration });
  }

  addEventListener("resize", () => {
    if (!current) return;
    draw(current, true);
    if (motionCanvas.hidden && !animationFrame) return;
    cancelAnimationFrame(animationFrame);
    refreshMotion(true);
  });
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
        stopMotion();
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
      stopMotion();
      stopConnection?.();
      stopConnection = undefined;
    });
    addEventListener("pageshow", open);
    open();
  }
} catch (error) {
  console.error(error);
}
