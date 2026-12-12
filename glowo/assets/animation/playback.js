import { createMotionRenderer } from "../render/motion.js";
import { createWaveGeometry, waveDimmingMask } from "./wave.js";

const FRAME_INTERVAL = 1000 / 30 - 2;

export function createPlayback(stage) {
  const { motion: canvas, dimming, layer } = stage;
  let style, starts, still, waveDuration;
  let animationFrame, startedAt, lastFrame;
  let render, waveGeometry;

  function clearDimmingWave() {
    if (dimming.style.backgroundImage) {
      dimming.style.willChange = "";
      dimming.style.backgroundImage = "";
      dimming.style.backgroundColor = style["dimming-color"];
    }
  }

  function stop() {
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
    canvas.hidden = true;
    clearDimmingWave();
  }

  function draw(now) {
    const seconds = Math.max(0, now - startedAt) / 1000;
    const entering = seconds < waveDuration;
    if ((!render && !entering) || (!still && seconds >= style.duration) ||
        (!style.effects.length && !entering)) {
      stop();
      return;
    }

    if (!dimming.hidden && waveGeometry) {
      if (entering) {
        // Paint the tinted gradient once instead of masking a second full-size
        // surface. Keep opacity separate until the wave becomes a solid fill.
        if (!dimming.style.backgroundImage) {
          dimming.style.willChange = "opacity";
          dimming.style.backgroundColor = "transparent";
        }
        dimming.style.backgroundImage = waveDimmingMask(waveGeometry, seconds / waveDuration, style["dimming-color"]);
      } else {
        clearDimmingWave();
        waveGeometry = undefined;
      }
    }
    if (render && (entering || now - lastFrame >= FRAME_INTERVAL || still)) {
      const moving = render(seconds, still);
      lastFrame = now;
      // The final halo can stay on the canvas while the layer fades out.
      if (!moving) {
        animationFrame = undefined;
        return;
      }
    }
    if (!still) {
      animationFrame = requestAnimationFrame(draw);
    }
  }

  function refresh(box, resizing, prepared) {
    waveGeometry = waveDuration && createWaveGeometry(
      box.width,
      box.height,
      style["entrance-origin"],
      style.depth
    );
    render = createMotionRenderer(canvas, style, { starts, waveDuration, waveGeometry, prepared, box });
    canvas.hidden = !render;
    if (!resizing) {
      startedAt = performance.now();
    }
    lastFrame = -Infinity;
    draw(resizing ? performance.now() : startedAt);
  }

  function play(current, box, options) {
    style = current;
    still = options.still;
    starts = options.starts;
    waveDuration = options.waveDuration;
    refresh(box, false, options.prepared);
  }

  function resize() {
    if (!style) {
      return;
    }
    const box = layer.getBoundingClientRect();
    stage.drawBase(style, box, true);
    if (canvas.hidden && !animationFrame) {
      return;
    }
    // Preserve the activation clock and all randomized starts across resizes.
    cancelAnimationFrame(animationFrame);
    refresh(box, true);
  }

  return { play, stop, resize };
}
