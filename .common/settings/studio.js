import { resourcesFor } from "./settings-context.js";
import { flatten, settingsGroups, decode, encode, literal, connect } from "./config.js";
import { createFieldRenderer } from "./components/cards/setting-card.js";
import { createLeftSide } from "./components/view/left-side.js";
import { createWebSocketEndpoint } from "./components/view/websocket-endpoint.js";
import { createEventView } from "./components/view/event-view.js";
import { createLinkBar } from "./components/view/link-bar.js";
import { createPreviewView } from "./components/view/preview-view.js";
import { createPreviewMode } from "./components/view/preview-mode.js";

import { createEventProfilesView } from "./components/view/event-profiles-view.js";

const sidebar = createLeftSide();
const preview = createPreviewView();
document.querySelector(".workbench").append(sidebar.element, preview.element);

try {
  const { widget:widgetURL, schema:schemaURL, eventModule } = resourcesFor(location.href);
  const response = await fetch(schemaURL);
  if (!response.ok) throw new Error("Could not read settings.json");
  const schema = await response.json();
  const hasEvents = schema.eventProfiles || Object.keys(schema.events ?? {}).length > 0;
  const adapter = hasEvents ? await import(eventModule) : {};
  const groups = settingsGroups(schema);
  const fields = flatten(groups);
  if (new Set(fields.map(field => field.id)).size !== fields.length) throw new Error("Duplicate setting IDs");

  const params = new URLSearchParams(location.search);
  let state = decode(fields, params);
  const eventModel = adapter.createEventProfiles?.(schema);
  let profiles = eventModel?.read(params), selectedProfile = profiles?.[0]?.id;
  let previewMode = "static", previewReady = false, pendingPlayback = false;
  let displayedPacket = eventModel?.sample(profiles[0]);
  const profileFor = id => profiles?.find(profile => profile.id === id);
  let packet = displayedPacket ?? adapter.samples?.native, currentTarget, connectedKey, stopConnection;
  const getValue = id => state.values[id];
  const getBinding = id => state.bindings[id];

  function syncPreview(trigger = false) {
    const url = encode(fields, state, widgetURL);
    if (eventModel) {
      eventModel.write(url.searchParams, profiles);
      sidebar.events.setPreviewEvents(profiles, selectedProfile, playProfile);
    }
    linkBar.setURL(url);
    if (!previewReady) { pendingPlayback ||= trigger; return; }
    preview.post({ kind:"configure", query:url.search, mode:previewMode, trigger,
      packet:eventModel ? displayedPacket : packet, ...(selectedProfile ? { profileId:selectedProfile } : {}) });
  }
  function playProfile(id) {
    const profile = profileFor(id);
    if (!profile?.enabled) return;
    selectedProfile = id;
    displayedPacket = eventModel.sample(profile);
    inspectPacket(displayedPacket);
    syncPreview(true);
  }
  function highlight(target, profileId) {
    currentTarget = { target, profileId };
    preview.post({ kind:"highlight", ...currentTarget });
  }
  function inspectPacket(next) {
    packet = next;
    sidebar.events.showPacket(next);
    eventView.refresh();
  }
  function showPacket(next) {
    inspectPacket(next);
    if (eventModel) {
      const profile = eventModel.match(profiles, next);
      if (profile?.enabled) {
        selectedProfile = profile.id;
        displayedPacket = next;
        syncPreview(true);
      }
    } else {
      syncPreview(true);
    }
  }
  function syncSocket() {
    const protocol = eventModel?.protocol ?? adapter.protocol;
    if (!protocol) return;
    const { host, port, source } = state.values;
    const key = host + "|" + port + "|" + source;
    if (key === connectedKey) return;
    connectedKey = key;
    stopConnection?.();
    stopConnection = connect({ host, port, source, onPacket:showPacket, onStatus:sidebar.setStatus, protocol });
  }
  function changeValue(field, value, refresh) {
    state.values[field.id] = literal(field, value);
    refresh?.();
    syncPreview();
    if (field.id === "source") syncSocket();
  }
  function replaceState(params) {
    state = decode(fields, params);
    pendingPlayback = false;
    if (eventModel) {
      profiles = eventModel.read(params);
      selectedProfile = profiles[0]?.id;
      displayedPacket = eventModel.sample(profiles[0]);
      inspectPacket(displayedPacket);
    }
    render();
    syncPreview();
    syncSocket();
  }

  const eventView = createEventView({
    schema, inspector:sidebar.element,
    getPacket:() => packet,
    getBinding, tell:sidebar.tell,
    onBinding(field, binding) {
      const profile = profileFor(field.profileId);
      if (profile) eventModel.setBinding(profile, field.valueKey, binding);
      else state.bindings[field.id] = binding;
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
  const profilesView = eventModel && createEventProfilesView({
    model:eventModel, getProfiles:() => profiles,
    onChange:syncPreview,
    onRename(profile) {
      if (selectedProfile === profile.id) {
        displayedPacket = eventModel.sample(profile);
        inspectPacket(displayedPacket);
      }
    },
    onRemove(profile) {
      profiles = profiles.filter(entry => entry !== profile);
      if (selectedProfile === profile.id) {
        selectedProfile = profiles[0]?.id;
        pendingPlayback = false;
        displayedPacket = eventModel.sample(profiles[0]);
        inspectPacket(displayedPacket);
      }
    },
    highlight, openPicker:eventView.open, closePicker:eventView.close, tell:sidebar.tell
  });
  const render = sidebar.configure({
    groups, renderField:cards.renderField, beforeRender:eventView.close, highlight, renderExtra:profilesView?.render,
    renderEndpoint:fields => createWebSocketEndpoint(fields, { getValue, changeValue, syncSocket, highlight, openPicker:eventView.open })
  });
  const linkBar = createLinkBar({
    widgetURL, name:schema.name, tell:sidebar.tell, onImport:replaceState,
    onReset() {
      cards.clearExpanded();
      profilesView?.clearExpanded();
      replaceState(new URLSearchParams());
    }
  });
  document.body.prepend(linkBar.element);
  document.body.append(linkBar.importer);
  sidebar.addPreviewMode(createPreviewMode({
    getValue:() => previewMode,
    onChange(mode) {
      if (previewMode === mode) return;
      previewMode = mode;
      pendingPlayback = false;
      syncPreview();
    }
  }));
  if (!eventModel) sidebar.events.onSample(adapter.samples, showPacket);
  addEventListener("pagehide", () => { stopConnection?.(); connectedKey = undefined; });
  addEventListener("pageshow", syncSocket);
  preview.load(widgetURL, () => {
    previewReady = true;
    syncPreview(pendingPlayback);
    pendingPlayback = false;
    highlight(currentTarget?.target, currentTarget?.profileId);
  });

  render();
  sidebar.events.showPacket(packet);
  syncPreview();
  syncSocket();
} catch (error) {
  console.error(error);
  sidebar.showError();
  sidebar.tell("Could not load widget settings.");
}
