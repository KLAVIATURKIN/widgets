import { createEventProfiles } from "./events.js";
import { connect, connectionFields, decode, listenToEditor } from "./assets/runtime.js";
import { createStage } from "./assets/render/stage.js";
import { createPlayer } from "./assets/animation/player.js";

function startLive(model, stage, duration, params) {
  const profiles = model.read(params);
  const endpoint = decode(connectionFields, params).values;
  const player = createPlayer(stage, duration);
  let disconnect;

  function onPacket(packet) {
    const profile = model.match(profiles, packet);
    if (profile?.enabled) {
      player.show(profile, packet);
    }
  }

  function open() {
    if (!disconnect) {
      disconnect = connect({
        ...endpoint,
        protocol: model.protocol,
        onPacket,
        // Connection status belongs to the editor, never the OBS overlay.
        onStatus() {}
      });
    }
  }

  addEventListener("pagehide", () => {
    player.stop();
    disconnect?.();
    disconnect = undefined;
  });
  addEventListener("pageshow", open);
  open();
}

async function start() {
  const params = new URLSearchParams(location.search);
  const response = await fetch("./settings/settings.json");
  if (!response.ok) {
    throw new Error("Missing alerts settings");
  }
  const schema = await response.json();
  const model = createEventProfiles(schema);
  const stage = createStage(document.querySelector(".shell"), model);
  const duration = schema.previewTimeline.duration;
  if (params.get("preview") === "1" && parent !== window) {
    listenToEditor({
      onConfigure({ query, profileId, packet, trigger }) {
        const profiles = model.read(new URLSearchParams(query));
        const profile = profiles.find(candidate => candidate.id === profileId);
        if (profile?.enabled && packet) {
          stage.configure(profile, packet, trigger);
        } else {
          stage.hide();
        }
      },
      onSeek: time => stage.draw(Math.min(duration, time)),
      onHighlight: stage.highlight
    });
  } else {
    startLive(model, stage, duration, params);
  }
}

await start();
