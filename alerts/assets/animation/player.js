// Only the live source owns a frame loop. A new enabled event takes over the
// single alert slot immediately, just as it does in glowo.
export function createPlayer(stage, frames = window) {
  let duration;
  let request;
  let start;

  function stop() {
    frames.cancelAnimationFrame(request);
    request = undefined;
    stage.hide();
  }

  function tick(now) {
    start ??= now;
    if (now - start >= duration) {
      stop();
      return;
    }
    stage.draw(now - start);
    request = frames.requestAnimationFrame(tick);
  }

  function show(profile, packet) {
    const next = stage.configure(profile, packet, true);
    if (!next) {
      // An event with no displayable stage does not interrupt an active alert.
      return;
    }
    frames.cancelAnimationFrame(request);
    duration = next;
    start = undefined;
    request = frames.requestAnimationFrame(tick);
  }
  return { show, stop };
}
