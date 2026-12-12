import { paintGlow } from "./geometry/glow-field.js";

export function createStage(layer) {
  const glow = layer.querySelector("#glow");
  const dimming = layer.querySelector("#dimming");
  const motion = layer.querySelector("#motion");
  let previousStyle;
  let shownProfile;
  let highlight;

  function drawBase(style, box, force = false) {
    const { color, depth, brightness } = style;
    const { width, height } = box;
    if (!force && previousStyle?.color === color && previousStyle.depth === depth &&
        previousStyle.brightness === brightness && previousStyle.width === width && previousStyle.height === height) {
      return;
    }
    paintGlow(glow, style, box);
    previousStyle = { color, depth, brightness, width, height };
  }

  function updateHighlight() {
    layer.dataset.highlight = highlight?.profileId === shownProfile ? highlight?.target ?? "" : "";
  }

  function showBase(profileId, style) {
    layer.dataset.glowing = String(style.brightness > 0);
    shownProfile = profileId;
    dimming.hidden = !style.dimming || style["dimming-opacity"] === 0;
    dimming.style.backgroundColor = style["dimming-color"];
    dimming.style.opacity = style["dimming-opacity"] / 100;
    updateHighlight();
    const box = layer.getBoundingClientRect();
    drawBase(style, box);
    return box;
  }

  return {
    layer, motion, dimming, drawBase, showBase,
    highlight(message) {
      highlight = message;
      updateHighlight();
    }
  };
}
