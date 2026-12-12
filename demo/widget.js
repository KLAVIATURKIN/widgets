import { protocol } from "./events.js";

const preview = new URLSearchParams(location.search).get("preview") === "1" && parent !== window;
const card = document.querySelector(".signal");
const message = document.querySelector("#message");
const badge = document.querySelector(".signal-badge");
const fonts = { system: "system-ui, sans-serif", serif: "Georgia, serif", mono: "ui-monospace, Consolas, monospace" };

try {
  const { widgetFields, decode, resolve, connect } =
    await import("../.common/runtime/config.js").catch(() => import("../common/runtime/config.js"));
  const response = await fetch("./settings/settings.json");
  if (!response.ok) throw new Error("Missing settings");
  const schema = await response.json();
  const fields = widgetFields(schema);
  let state = decode(fields, new URLSearchParams(location.search));
  let packet, previewMode;

  function render() {
    const v = resolve(fields, schema, state, packet);
    card.hidden = (!preview || previewMode === "dynamic") && !packet && /\{[A-Za-z0-9_.-]+\}/.test(state.values.message);
    message.textContent = v.message;
    badge.hidden = !v.showBadge;
    card.dataset.layout = v.layout;
    card.style.setProperty("--accent", v.accent);
    card.style.setProperty("--width", v.width + "px");
    card.style.setProperty("--message", v.messageColor);
    card.style.setProperty("--size", v.messageSize + "px");
    card.style.setProperty("--font", fonts[v.messageFont] ?? fonts.system);
  }
  if (preview) {
    addEventListener("message", event => {
      if (event.origin !== location.origin || event.source !== parent || event.data?.channel !== "signal-preview") return;
      if (event.data.kind === "configure") {
        const { mode, trigger, query, packet:next } = event.data;
        state = decode(fields, new URLSearchParams(query));
        if (mode !== "dynamic" || trigger) packet = next;
        else if (previewMode !== mode) packet = undefined;
        previewMode = mode;
        render();
      } else if (event.data.kind === "highlight") {
        for (const element of document.querySelectorAll("[data-target]")) {
          element.classList.toggle("highlight", element.dataset.target === event.data.target);
        }
      }
    });
    parent.postMessage({ channel: "signal-preview", kind: "ready" }, location.origin);
  } else {
    connect({ host: state.values.host, port: state.values.port, source: state.values.source, protocol, onStatus() {}, onPacket(next) { packet = next; render(); } });
  }
  render();
} catch (error) {
  console.error(error);
  document.querySelector("#error").hidden = false;
}
