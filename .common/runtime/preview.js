// The same-origin settings frame owns preview time. No widget opens a second
// socket or advances its own animation while the editor is driving it.
export function listenToEditor({ onConfigure, onSeek, onHighlight }) {
  const channel = "signal-preview";
  addEventListener("message", event => {
    const message = event.data;
    if (event.origin !== location.origin || event.source !== parent || message?.channel !== channel) {
      return;
    }
    if (message.kind === "configure") {
      onConfigure(message);
    } else if (message.kind === "seek" && Number.isFinite(message.time)) {
      onSeek(Math.max(0, message.time));
    } else if (message.kind === "highlight") {
      onHighlight(message);
    }
  });
  parent.postMessage({ channel, kind: "ready" }, location.origin);
}
