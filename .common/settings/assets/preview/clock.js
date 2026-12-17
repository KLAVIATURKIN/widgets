// The editor owns preview time. A seek never edits the OBS URL or sends an event.
export function createClock({ duration, initial }, update, frames = window) {
  let time = initial;
  let playing = false;
  let speed = 1;
  let previous;
  let request;

  function publish() {
    update({ time, playing, speed });
  }

  function tick(now) {
    if (previous !== undefined) {
      time = (time + (now - previous) * speed) % duration;
    }
    previous = now;
    publish();
    request = frames.requestAnimationFrame(tick);
  }

  function play(next) {
    frames.cancelAnimationFrame(request);
    previous = undefined;
    playing = next;
    if (playing) {
      request = frames.requestAnimationFrame(tick);
    }
    publish();
  }

  function seek(value) {
    time = Math.min(duration, Math.max(0, value));
    play(false);
  }

  function restart() {
    time = 0;
    play(true);
  }

  function halfSpeed() {
    speed = speed === 1 ? 0.5 : 1;
    publish();
  }

  return { seek, restart, halfSpeed, toggle: () => play(!playing), publish };
}
