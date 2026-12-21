import { createTimeline } from "../preview/timeline.js";
import { loadSettings } from "../model/schema.js";
import { createSettingsState } from "../model/state.js";
import { createLeftSide } from "../sidebar/sidebar.js";
import { createLinkBar } from "./link-bar.js";
import { createFieldRenderer } from "../ui/card/field.js";
import { createEventView } from "../sidebar/binding/picker.js";
import { createEventProfilesView } from "../sidebar/events/profiles.js";
import { createEventController } from "../sidebar/events/controller.js";
import { createPreviewView } from "../preview/frame.js";
import { previewTiming } from "../preview/clock.js";
import { createPreviewController } from "../preview/controller.js";
import { createWebSocketEndpoint } from "../sidebar/connection/endpoint.js";
import { createConnection } from "../sidebar/connection/streamer-bot.js";

// The editor document owns one sidebar and one preview frame per launch.
export function createEditor() {
  const sidebar = createLeftSide();
  const frame = createPreviewView();
  document.querySelector(".workbench").append(sidebar.element, frame.element);

  return {
    async open(href) {
      const settings = await loadSettings(href);
      const state = createSettingsState(settings, new URL(href).searchParams);
      const timeline = createTimeline(frame, previewTiming(settings.schema));
      mountEditor(settings, state, sidebar, createPreviewController(frame), timeline);
    },
    showError() {
      sidebar.showError();
      sidebar.tell("Could not load widget settings.");
    }
  };
}

// Wire the inspector, form, URL and preview once. Rerenders replace only the field cards.
function mountEditor(settings, state, sidebar, preview, timeline) {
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
    getBinding(field) {
      const profile = state.profileFor(field.profileId);
      return profile ? model.getBinding(profile, field.valueKey) : state.getBinding(field.id);
    },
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
  // Use one serialized URL for both OBS and the iframe. Only events trigger playback.
  function sync(trigger = false, reset = false) {
    const url = state.toURL();
    if (model) {
      sidebar.events.setPreviewEvents(state.getProfiles(), events.selectedId(), events.play);
    }
    links.setURL(url);
    preview.configure(url.search, events.displayedPacket(), events.selectedId(), trigger);
    const profile = state.profileFor(events.selectedId());
    const timing = model?.previewTiming?.(profile, events.displayedPacket()) ?? previewTiming(schema, profile);
    timeline.configure(timing, trigger, reset);
  }

  function replace(params) {
    state.replace(params);
    events.reset();
    form.render();
    sync(false, true);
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
      onExpand: events.focus,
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
