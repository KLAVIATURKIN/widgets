import { button, iconButton } from "../ui/button/button.js";
import { el, fromMarkup } from "../ui/dom.js";
import { createClock } from "./clock.js";

const playPath = "M6 3l14 9-14 9z";
const pausePath = "M6 4h4v16H6zm8 0h4v16h-4z";

export function createTimeline(frame, options) {
  const toolbar = el("div", { className: "preview-timeline" });
  toolbar.setAttribute("role", "group");
  toolbar.setAttribute("aria-label", "Preview playback");
  const play = iconButton("", "Play", () => clock.toggle());
  const replay = iconButton("", "Replay", () => clock.restart());
  play.append(fromMarkup('<svg aria-hidden="true" viewBox="0 0 24 24"><path/></svg>'));
  replay.append(fromMarkup(
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5v6h6M4 11a8.3 8.3 0 1 1 1.7 6"/></svg>'
  ));
  const icon = play.querySelector("path");
  const seek = el("input", { type: "range", min: 0, step: 1 });
  seek.setAttribute("aria-label", "Preview time");
  const elapsed = el("time");
  const slow = button("0.5×", () => clock.halfSpeed(), { title: "Half speed" });
  let wasPlaying;

  function update({ time, playing, speed }, duration) {
    if (playing !== wasPlaying) {
      play.title = playing ? "Pause" : "Play";
      play.setAttribute("aria-label", play.title);
      icon.setAttribute("d", playing ? pausePath : playPath);
      wasPlaying = playing;
    }
    const current = (time / 1000).toFixed(1);
    slow.setAttribute("aria-pressed", String(speed === 0.5));
    if (Number(seek.max) !== duration || !seek.max) {
      seek.max = duration;
      play.disabled = replay.disabled = slow.disabled = seek.disabled = duration === 0;
    }
    seek.value = Math.round(time);
    seek.setAttribute("aria-valuetext", current + " seconds");
    elapsed.textContent = current + " / " + (duration / 1000).toFixed(1) + " s";
    frame.post({ kind: "seek", time });
  }

  const clock = createClock(options, update);
  seek.addEventListener("input", () => clock.seek(seek.valueAsNumber));
  toolbar.append(play, replay, seek, elapsed, slow);
  frame.element.append(toolbar);
  return clock;
}
