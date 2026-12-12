const CHANNEL = "signal-preview";

export function listenToEditor({ onHighlight, onConfigure }) {
  addEventListener("message", event => {
    if (event.origin !== location.origin || event.source !== parent || event.data?.channel !== CHANNEL) {
      return;
    }
    if (event.data.kind === "highlight") {
      onHighlight(event.data);
    } else if (event.data.kind === "configure") {
      onConfigure(event.data);
    }
  });
  parent.postMessage({ channel: CHANNEL, kind: "ready" }, location.origin);
}
