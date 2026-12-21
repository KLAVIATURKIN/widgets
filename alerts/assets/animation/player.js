// Only the live source owns a frame loop. Keep the newest displayable alert
// between paints so a burst measures the DOM and loads images just once.
export function createPlayer(stage, frames = window) {
  let duration, request, start, pending;

  function stop() {
    frames.cancelAnimationFrame(request);
    request = pending = undefined;
    stage.hide();
  }

  function tick(now) {
    if (pending) {
      duration = stage.configure(pending, true);
      pending = undefined;
      start = now;
    }
    if (now - start >= duration) {
      stop();
      return;
    }
    stage.draw(now - start);
    request = frames.requestAnimationFrame(tick);
  }

  function show(alert) {
    if (!alert.sequence.duration) {
      return;
    }
    pending = alert;
    request ??= frames.requestAnimationFrame(tick);
  }
  return { show, stop };
}
