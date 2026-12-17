import { button } from "../ui/button/button.js";
import { el } from "../ui/dom.js";
import { createClock } from "./clock.js";

export function createTimeline(frame, options) {
  const toolbar = el("div", { className: "preview-timeline" });
  toolbar.setAttribute("role", "group");
  toolbar.setAttribute("aria-label", "Preview playback");
  const play = button("Play", () => clock.toggle());
  const replay = button("Replay", () => clock.restart());
  const seek = el("input", { type: "range", min: 0, max: options.duration, step: 1 });
  seek.setAttribute("aria-label", "Preview time");
  const elapsed = el("time");
  const slow = button("0.5×", () => clock.halfSpeed(), { title: "Half speed" });
  const total = (options.duration / 1000).toFixed(1);

  function update({ time, playing, speed }) {
    const current = (time / 1000).toFixed(1);
    play.textContent = playing ? "Pause" : "Play";
    slow.setAttribute("aria-pressed", String(speed === 0.5));
    seek.value = Math.round(time);
    seek.setAttribute("aria-valuetext", current + " seconds");
    elapsed.textContent = current + " / " + total + " s";
    frame.post({ kind: "seek", time });
  }

  const clock = createClock(options, update);
  seek.addEventListener("input", () => clock.seek(seek.valueAsNumber));
  toolbar.append(play, replay, seek, elapsed, slow);
  frame.element.classList.add("with-timeline");
  frame.element.append(toolbar);
  return clock;
}
