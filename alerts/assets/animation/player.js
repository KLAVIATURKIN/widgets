// Only the live source owns a frame loop. A new enabled event takes over the
// single alert slot immediately, just as it does in glowo.
export function createPlayer(stage, duration, frames = window) {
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
    frames.cancelAnimationFrame(request);
    start = undefined;
    stage.configure(profile, packet, true);
    request = frames.requestAnimationFrame(tick);
  }
  return { show, stop };
}
