// Fixed-length alerts and per-event durations share one millisecond clock.
export function previewTiming(schema, profile) {
  const { durationSecondsField, duration = 13000, initial } = schema.previewTimeline ?? {};
  const seconds = profile?.values[durationSecondsField];
  const length = seconds > 0 ? Math.round(seconds * 1000) : duration;
  return { duration: length, initial: Math.min(initial ?? length / 3, length) };
}

export function createClock(options, update, frames = window) {
  let { duration, initial: time } = options;
  let playing = false;
  let speed = 1;
  let previous;
  let request;

  function publish() {
    update({ time, playing, speed }, duration);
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
    playing = next && duration > 0;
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

  function configure(timing, trigger = false, reset = false) {
    // A paused preview may have lost the card under its playhead. Let
    // multi-stage widgets choose a visible frame when the sequence changes.
    const changed = timing.resetOnDurationChange && duration !== timing.duration;
    const restore = !duration || (!playing && changed);
    time = restore ? timing.initial : time * (timing.duration / duration);
    duration = timing.duration;
    if (!duration || reset || (restore && !trigger)) {
      seek(timing.initial);
    } else if (trigger) {
      restart();
    } else {
      publish();
    }
  }

  return { seek, restart, halfSpeed, toggle: () => play(!playing), publish, configure };
}
