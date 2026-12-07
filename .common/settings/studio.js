import { resourcesFor } from "./settings-context.js";
import { flatten, settingsGroups, decode, encode, literal, samples, connect } from "./config.js";
import { createFieldRenderer } from "./components/cards/setting-card.js";
import { createLeftSide } from "./components/view/left-side.js";
import { createWebSocketEndpoint } from "./components/view/websocket-endpoint.js";
import { createEventView } from "./components/view/event-view.js";
import { createLinkBar } from "./components/view/link-bar.js";
import { createPreviewView } from "./components/view/preview-view.js";

const sidebar = createLeftSide();
const preview = createPreviewView();
document.querySelector(".workbench").append(sidebar.element, preview.element);

try {
  const { widget:widgetURL, schema:schemaURL } = resourcesFor(location.href);
  const response = await fetch(schemaURL);
  if (!response.ok) throw new Error("Could not read settings.json");
  const schema = await response.json();
  const groups = settingsGroups(schema);
  const fields = flatten(groups);
  if (new Set(fields.map(field => field.id)).size !== fields.length) throw new Error("Duplicate setting IDs");

  let state = decode(fields, new URLSearchParams(location.search));
  let packet = samples.native, currentTarget, connectedKey, stopConnection;
  const getValue = id => state.values[id];
  const getBinding = id => state.bindings[id];

  function syncPreview() {
    const url = encode(fields, state, widgetURL);
    linkBar.setURL(url);
    preview.post({ kind:"configure", query:url.search, packet });
  }
  function highlight(target) {
    currentTarget = target;
    preview.post({ kind:"highlight", target });
  }
  function showPacket(next) {
    packet = next;
    sidebar.events.showPacket(next);
    syncPreview();
    eventView.refresh();
  }
  function syncSocket() {
    const { host, port, source } = state.values;
    const key = host + "|" + port + "|" + source;
    if (key === connectedKey) return;
    connectedKey = key;
    stopConnection?.();
    stopConnection = connect({ host, port, source, onPacket:showPacket, onStatus:sidebar.setStatus });
  }
  function changeValue(field, value, refresh) {
    state.values[field.id] = literal(field, value);
    refresh?.();
    syncPreview();
    if (field.id === "source") syncSocket();
  }
  function replaceState(params) {
    state = decode(fields, params);
    render();
    syncPreview();
    syncSocket();
  }

  const eventView = createEventView({
    schema, inspector:sidebar.element, getPacket:() => packet, getBinding, tell:sidebar.tell,
    onBinding(id, binding) {
      state.bindings[id] = binding;
      syncPreview();
      render();
    }
  });
  const cards = createFieldRenderer({
    getValue, getBinding, changeValue, commitConnection:syncSocket, highlight, openPicker:eventView.open,
    removeBinding(id) {
      delete state.bindings[id];
      syncPreview();
      render();
    }
  });
  const render = sidebar.configure({
    groups, renderField:cards.renderField, beforeRender:eventView.close, highlight,
    renderEndpoint:fields => createWebSocketEndpoint(fields, { getValue, changeValue, syncSocket, highlight, openPicker:eventView.open })
  });
  const linkBar = createLinkBar({
    widgetURL, name:schema.name, tell:sidebar.tell, onImport:replaceState,
    onReset() {
      cards.clearExpanded();
      replaceState(new URLSearchParams());
    }
  });
  document.body.prepend(linkBar.element);
  document.body.append(linkBar.importer);
  sidebar.events.onSample(showPacket);
  addEventListener("pagehide", () => { stopConnection?.(); connectedKey = undefined; });
  addEventListener("pageshow", syncSocket);
  preview.load(widgetURL, () => {
    syncPreview();
    highlight(currentTarget);
  });

  render();
  showPacket(samples.native);
  syncSocket();
} catch (error) {
  console.error(error);
  sidebar.showError();
  sidebar.tell("Could not load widget settings.");
}
