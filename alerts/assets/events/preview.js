// Preview packets come exclusively from the shared editor. The iframe has no
// socket and no independent clock, so edits and seeks use exactly the same frame.
export function startPreview(model, stage, duration) {
  const channel = "signal-preview";
  addEventListener("message", event => {
    const message = event.data;
    if (event.origin !== location.origin || event.source !== parent || message?.channel !== channel) {
      return;
    }
    if (message.kind === "configure") {
      const profiles = model.read(new URLSearchParams(message.query));
      const profile = profiles.find(candidate => candidate.id === message.profileId);
      if (profile?.enabled && message.packet) {
        stage.configure(profile, message.packet, message.trigger);
      } else {
        stage.hide();
      }
    } else if (message.kind === "seek" && Number.isFinite(message.time)) {
      stage.draw(Math.max(0, Math.min(duration, message.time)));
    } else if (message.kind === "highlight") {
      stage.highlight(message);
    }
  });
  parent.postMessage({ channel, kind: "ready" }, location.origin);
}
