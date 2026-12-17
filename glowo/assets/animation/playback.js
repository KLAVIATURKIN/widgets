import { createMotionRenderer } from "../render/motion.js";
import { createWaveGeometry, waveDimmingMask } from "./wave.js";

const FRAME_INTERVAL = 1000 / 30 - 2;

export function createPlayback(stage) {
  const { motion: canvas, dimming, layer } = stage;
  let style, starts, waveDuration, preview;
  let animationFrame, startedAt, lastFrame;
  let render, waveGeometry;
  let time = 0;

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
    style = undefined;
    render = undefined;
  }

  function draw(ms) {
    const seconds = ms / 1000;
    const entering = seconds < waveDuration;
    // Keep the geometry after the wave ends so a backward seek can reveal it again.
    if (!dimming.hidden && entering) {
      if (!dimming.style.backgroundImage) {
        dimming.style.willChange = "opacity";
        dimming.style.backgroundColor = "transparent";
      }
      dimming.style.backgroundImage = waveDimmingMask(
        waveGeometry, seconds / waveDuration, style["dimming-color"]
      );
    } else {
      clearDimmingWave();
    }
    canvas.hidden = !render || (!entering && !style.effects.length);
    if (canvas.hidden) {
      return entering;
    }
    if (preview || entering || ms - lastFrame >= FRAME_INTERVAL) {
      lastFrame = ms;
      return render(seconds);
    }
    return true;
  }

  function tick(now) {
    const ms = Math.max(0, now - startedAt);
    if (ms >= style.duration * 1000) {
      stop();
    } else if (draw(ms)) {
      animationFrame = requestAnimationFrame(tick);
    } else {
      // The final halo can stay on the canvas while the layer fades out.
      cancelAnimationFrame(animationFrame);
      animationFrame = undefined;
    }
  }

  function seek(ms) {
    if (preview && style) {
      time = ms;
      draw(ms);
    }
  }

  function refresh(box, prepared) {
    waveGeometry = waveDuration && createWaveGeometry(
      box.width, box.height, style["entrance-origin"], style.depth
    );
    render = createMotionRenderer(canvas, style, { starts, waveDuration, waveGeometry, prepared, box });
    lastFrame = -Infinity;
    if (preview) {
      draw(time);
    } else {
      tick(performance.now());
    }
  }

  function play(current, box, options) {
    style = current;
    preview = options.preview;
    starts = options.starts;
    waveDuration = options.waveDuration;
    time = options.time ?? 0;
    startedAt = performance.now();
    refresh(box, options.prepared);
  }

  function resize() {
    if (style) {
      const box = layer.getBoundingClientRect();
      stage.drawBase(style, box, true);
      cancelAnimationFrame(animationFrame);
      refresh(box);
    }
  }

  return { play, stop, resize, seek };
}
