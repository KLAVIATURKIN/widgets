import { resourcesFor } from "./settings-context.js";
import { flatten, settingsGroups, decode, encode, literal, samples, connect } from "./config.js";
import { createFieldRenderer } from "./components/cards/setting-card.js";
import { createLeftSide } from "./components/view/left-side.js";
import { createWebSocketEndpoint } from "./components/view/websocket-endpoint.js";
import { createEventView } from "./components/view/event-view.js";
import { createLinkBar } from "./components/view/link-bar.js";
import { createPreviewView } from "./components/view/preview-view.js";
import { createPreviewMode } from "./components/view/preview-mode.js";

import { createEventProfiles } from "./event-profiles.js";
import { createEventProfilesView } from "./components/view/event-profiles-view.js";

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

  const params = new URLSearchParams(location.search);
  let state = decode(fields, params);
  const eventModel = schema.eventProfiles ? createEventProfiles(schema) : null;
  let profiles = eventModel?.read(params), selectedProfile = profiles?.[0]?.id;
  const packets = new Map();
  let previewMode = "static", previewReady = false, pendingPlayback = false;
  let displayedPacket = eventModel?.sample(profiles[0]);
  const profileFor = id => profiles?.find(profile => profile.id === id);
  const packetFor = profile => profile && (packets.get(profile.id) ?? eventModel.sample(profile));
  let packet = samples.native, currentTarget, connectedKey, stopConnection;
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
    sidebar.events.showPacket(displayedPacket);
    syncPreview(true);
  }
  function highlight(target) {
    currentTarget = target;
    preview.post({ kind:"highlight", target });
  }
  function showPacket(next) {
    packet = next;
    sidebar.events.showPacket(next);
    if (eventModel) {
      const profile = eventModel.match(profiles, next);
      if (profile) packets.set(profile.id, next);
      if (profile?.enabled) {
        selectedProfile = profile.id;
        displayedPacket = next;
        syncPreview(true);
      }
    } else {
      syncPreview(true);
    }
    eventView.refresh();
  }
  function syncSocket() {
    const { host, port, source } = state.values;
    const key = host + "|" + port + "|" + source;
    if (key === connectedKey) return;
    connectedKey = key;
    stopConnection?.();
    stopConnection = connect({ host, port, source, onPacket:showPacket, onStatus:sidebar.setStatus, protocol:eventModel?.protocol });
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
      packets.clear();
      displayedPacket = eventModel.sample(profiles[0]);
      sidebar.events.showPacket(displayedPacket);
    }
    render();
    syncPreview();
    syncSocket();
  }

  const eventView = createEventView({
    schema, inspector:sidebar.element,
    getPacket:field => field.profileId ? packetFor(profileFor(field.profileId)) : packet,
    getBinding, tell:sidebar.tell,
    onBinding(id, binding) {
      const profile = profiles?.find(entry => id === "event-" + entry.id + "-color");
      if (profile) profile.bindColor = binding.key;
      else state.bindings[id] = binding;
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
      packets.delete(profile.id);
      if (selectedProfile === profile.id) {
        displayedPacket = eventModel.sample(profile);
        sidebar.events.showPacket(displayedPacket);
      }
    },
    onRemove(profile) {
      profiles = profiles.filter(entry => entry !== profile);
      packets.delete(profile.id);
      if (selectedProfile === profile.id) {
        selectedProfile = profiles[0]?.id;
        pendingPlayback = false;
        displayedPacket = packetFor(profiles[0]);
        sidebar.events.showPacket(displayedPacket);
      }
    },
    openPicker:eventView.open, tell:sidebar.tell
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
  if (!eventModel) sidebar.events.onSample(showPacket);
  addEventListener("pagehide", () => { stopConnection?.(); connectedKey = undefined; });
  addEventListener("pageshow", syncSocket);
  preview.load(widgetURL, () => {
    previewReady = true;
    syncPreview(pendingPlayback);
    pendingPlayback = false;
    highlight(currentTarget);
  });

  render();
  sidebar.events.showPacket(eventModel ? displayedPacket : samples.native);
  syncPreview();
  syncSocket();
} catch (error) {
  console.error(error);
  sidebar.showError();
  sidebar.tell("Could not load widget settings.");
}
