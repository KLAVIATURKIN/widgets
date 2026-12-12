import { loadSettings } from "./model/schema.js";
import { createSettingsState } from "./model/state.js";
import { createLeftSide } from "./layout/sidebar.js";
import { createLinkBar } from "./layout/link-bar.js";
import { createFieldRenderer } from "./card/field.js";
import { createEventView } from "./binding/picker.js";
import { createEventProfilesView } from "./events/profiles.js";
import { createEventController } from "./events/controller.js";
import { createPreviewView } from "./preview/frame.js";
import { createPreviewMode } from "./preview/mode.js";
import { createPreviewController } from "./preview/controller.js";
import { createWebSocketEndpoint } from "./connection/endpoint.js";
import { createConnection } from "./connection/streamer-bot.js";

// The shared page owns the editor. Each widget supplies its schema and event adapter.
async function start() {
  const sidebar = createLeftSide();
  const frame = createPreviewView();
  document.querySelector(".workbench").append(sidebar.element, frame.element);
  try {
    const settings = await loadSettings(location.href);
    const state = createSettingsState(settings, new URLSearchParams(location.search));
    mountEditor(settings, state, sidebar, createPreviewController(frame));
  } catch (error) {
    console.error(error);
    sidebar.showError();
    sidebar.tell("Could not load widget settings.");
  }
}

// Wire the inspector, form, URL and preview once. Rerenders replace only the field cards.
function mountEditor(settings, state, sidebar, preview) {
  const { widgetURL, schema, model, protocol, samples } = settings;
  const events = createEventController(settings, state, {
    inspect(packet) {
      sidebar.events.showPacket(packet);
      picker.refresh();
    },
    sync,
    cancelPending: preview.cancelPending
  });
  const connection = createConnection({
    protocol,
    getValue: state.getValue,
    onPacket: events.receive,
    onStatus: sidebar.setStatus
  });
  const picker = createEventView({
    schema,
    inspector: sidebar.element,
    getPacket: events.getPacket,
    getBinding: state.getBinding,
    tell: sidebar.tell,
    onBinding(field, binding) {
      state.setBinding(field, binding);
      sync();
      form.render();
    }
  });
  const form = createForm(settings, state, sidebar, {
    picker,
    events,
    sync,
    highlight: preview.highlight,
    syncSocket: connection.sync
  });
  const links = createLinkBar({
    widgetURL,
    name: schema.name,
    tell: sidebar.tell,
    onImport: replace,
    onReset() {
      form.clearExpanded();
      replace(new URLSearchParams());
    }
  });
  document.body.prepend(links.element);
  document.body.append(links.importer);
  sidebar.addPreviewMode(
    createPreviewMode({
      getValue: preview.getMode,
      onChange(mode) {
        if (preview.changeMode(mode)) {
          sync();
        }
      }
    })
  );

  // Use one serialized URL for both OBS and the iframe. Only events trigger playback.
  function sync(trigger = false) {
    const url = state.toURL();
    if (model) {
      sidebar.events.setPreviewEvents(state.getProfiles(), events.selectedId(), events.play);
    }
    links.setURL(url);
    preview.configure(url.search, events.displayedPacket(), events.selectedId(), trigger);
  }

  // Import and reset share the same state replacement and socket reconciliation.
  function replace(params) {
    state.replace(params);
    events.reset();
    form.render();
    sync();
    connection.sync();
  }

  if (!model) {
    sidebar.events.onSample(samples, events.receive);
  }
  addEventListener("pagehide", connection.stop);
  addEventListener("pageshow", connection.sync);
  preview.load(widgetURL, sync);
  form.render();
  sidebar.events.showPacket(events.getPacket());
  sync();
  connection.sync();
}

// Ordinary groups, event profiles and the shared endpoint use the same typed controls.
function createForm({ model, groups }, state, sidebar, { picker, events, sync, highlight, syncSocket }) {
  const { getValue, getBinding, getProfiles } = state;
  const openPicker = picker.open;

  function changeValue(field, value, refresh) {
    state.setValue(field, value);
    refresh?.();
    sync();
    if (field.id === "source") {
      syncSocket();
    }
  }

  const cards = createFieldRenderer({
    getValue,
    getBinding,
    changeValue,
    commitConnection: syncSocket,
    highlight,
    openPicker,
    removeBinding(id) {
      state.removeBinding(id);
      sync();
      render();
    }
  });
  const profiles =
    model &&
    createEventProfilesView({
      model,
      getProfiles,
      onChange: sync,
      onRename: events.rename,
      onRemove: events.remove,
      highlight,
      openPicker,
      closePicker: picker.close,
      tell: sidebar.tell
    });
  const render = sidebar.configure({
    groups,
    renderField: cards.renderField,
    beforeRender: picker.close,
    highlight,
    renderExtra: profiles?.render,
    renderEndpoint(fields) {
      return createWebSocketEndpoint(fields, {
        getValue,
        changeValue,
        syncSocket,
        highlight,
        openPicker
      });
    }
  });

  return {
    render,
    clearExpanded() {
      cards.clearExpanded();
      profiles?.clearExpanded();
    }
  };
}

await start();
