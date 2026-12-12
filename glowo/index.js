import { connect, connectionFields, decode } from "./assets/runtime.js";
import { createEventProfiles } from "./assets/events/profiles.js";
import { listenToEditor } from "./assets/preview/bridge.js";
import { createStage } from "./assets/render/stage.js";
import { createMotionPrep, peakMotionDepth } from "./assets/render/geometry/motion-prep.js";
import { loadGlowWasm, warmGlowWasm } from "./assets/render/wasm/painter.js";
import { randomizeMotionStarts } from "./assets/effects/highlights.js";
import { entranceTiming, entranceFrames, fadeOutFrames } from "./assets/animation/timeline.js";
import { createPlayback } from "./assets/animation/playback.js";

// Load the schema and URL settings, then choose live playback or editor preview.
async function start() {
  const params = new URLSearchParams(location.search);
  const preview = params.get("preview") === "1" && parent !== window;
  const response = await fetch("./settings/settings.json");
  if (!response.ok) {
    throw new Error("Missing glowo settings");
  }

  const model = createEventProfiles(await response.json());
  const profiles = model.read(params);
  const needsMotion = profiles.some(profile => profile.enabled && profile.effects.length);
  if (preview || needsMotion) {
    await loadGlowWasm();
  }

  const player = createPlayer(model, document.querySelector("#effect"));
  if (preview) {
    startPreview(model, profiles, player);
  } else {
    startLive(model, profiles, player, decode(connectionFields, params).values);
  }
}

// Warm the renderer and manage the Streamer.bot connection for the OBS source.
function startLive(
  model,
  profiles,
  player,
  { host, port, source }
) {
  let disconnect;

  // Match Twitch Follow, Sub, ReSub and Raid by ID. Actions use built-in or custom event names.
  function onPacket(packet) {
    const profile = model.match(profiles, packet);
    if (profile?.enabled) {
      player.show(profile, packet);
    }
  }

  // Connect on startup or page restore without opening a second socket.
  function connectToStreamerBot() {
    if (!disconnect) {
      disconnect = connect({
        host,
        port,
        source,
        protocol: model.protocol,
        // The overlay does not display connection status.
        onStatus() {},
        onPacket
      });
    }
  }

  // Stop playback and disconnect when navigating away.
  addEventListener("pagehide", () => {
    player.stopMotion();
    disconnect?.();
    disconnect = undefined;
  });
  addEventListener("pageshow", connectToStreamerBot);

  player.warmMotion(profiles);
  connectToStreamerBot();
  player.warmBase(profiles);
}

// Show the first profile until the editor sends its selection.
function startPreview(model, profiles, player) {
  let previewMode;
  player.show(profiles[0], undefined, true);

  listenToEditor({
    onHighlight: player.highlight,
    // Static previews reflect every edit; Dynamic previews wait for an enabled trigger.
    onConfigure({ mode, trigger, query, profileId, packet }) {
      if (mode !== previewMode) {
        player.reset();
        previewMode = mode;
      }

      const updated = model.read(new URLSearchParams(query));
      const profile = updated.find(candidate => candidate.id === profileId) ?? updated[0];
      if (mode !== "dynamic") {
        player.show(profile, packet, true);
      } else if (trigger && profile?.enabled) {
        player.show(profile, packet);
      }
    }
  });
}

// Coordinate one glow layer, its geometry cache and its animation timeline.
function createPlayer(model, layer) {
  const stage = createStage(layer);
  const playback = createPlayback(stage);
  const geometry = createMotionPrep();
  let activation = 0;
  let animation;

  // Size the geometry for the viewport and the maximum reach of the glow and its effects.
  function prepare(style) {
    return geometry.prepare(
      layer.getBoundingClientRect(),
      style.depth,
      peakMotionDepth(style)
    );
  }

  // Resolve event bindings and let only the latest request reach the screen.
  function show(profile, packet, still = false) {
    const version = ++activation;
    const style = model.resolve(profile, packet);
    const needsGeometry = !still && style.brightness > 0 && style.effects.length;
    const prepared = needsGeometry ? prepare(style) : undefined;

    // Keep the previous glow running until the newest event is ready.
    if (prepared instanceof Promise) {
      prepared.then(field => {
        if (version === activation) {
          present(profile.id, style, still, field);
        }
      });
    } else {
      present(profile.id, style, still, prepared);
    }
  }

  // Replace the current glow with a still frame or a timed entrance, hold and fade-out.
  function present(
    profileId,
    style,
    still,
    prepared
  ) {
    playback.stop();
    const startOpacity = Number(getComputedStyle(layer).opacity);
    animation?.cancel();
    const box = stage.showBase(profileId, style);

    // Static preview freezes the effects and skips both transitions.
    if (still) {
      playback.play(style, box, { still: true, starts: [], waveDuration: 0 });
      layer.style.opacity = "1";
      return;
    }

    // Entrance: Wave reveals the pixels and dimming mask; Fade uses opacity.
    const duration = style.duration * 1000;
    const wave = style.entrance === "wave";
    const speed = wave ? style["entrance-wave-speed"] : style["entrance-fade-speed"];
    const { attack, release } = entranceTiming(duration, speed);

    // Drift, Wave and Sweep start with the entrance and share one halo.
    playback.play(style, box, {
      still: false,
      starts: randomizeMotionStarts(style.effects),
      waveDuration: wave ? attack / 1000 : 0,
      prepared
    });

    // Hold at full opacity between the entrance and the final fade.
    layer.style.opacity = "";
    const fade = layer.animate([
      ...entranceFrames(wave ? 1 : startOpacity, attack, duration),
      ...fadeOutFrames(release, duration)
    ], { duration });
    animation = fade;
    // A previous fade must not stop a newer event.
    fade.onfinish = () => {
      if (animation === fade) {
        playback.stop();
      }
    };
  }

  // Cancel playback and invalidate pending work when the preview mode changes.
  function reset() {
    activation++;
    animation?.cancel();
    playback.stop();
    layer.style.opacity = "";
  }

  // Prepare the first enabled motion profile before its event arrives.
  function warmMotion(profiles) {
    const profile = profiles.find(candidate =>
      candidate.enabled && candidate.values.brightness > 0 && candidate.effects.length
    );
    if (profile) {
      Promise.resolve(prepare(model.resolve(profile))).then(prepared => {
        warmGlowWasm(prepared, profile.effects.length);
      });
    }
  }

  // Prepaint the first enabled halo while the layer is transparent.
  function warmBase(profiles) {
    const profile = profiles.find(candidate => candidate.enabled);
    if (!profile) {
      return;
    }

    // Never paint over an event that arrived before the idle callback.
    function drawIfIdle() {
      if (!activation) {
        stage.drawBase(model.resolve(profile), layer.getBoundingClientRect());
      }
    }

    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(drawIfIdle);
    } else {
      setTimeout(drawIfIdle, 0);
    }
  }

  addEventListener("resize", playback.resize);
  // Discard pending geometry before releasing the worker.
  addEventListener("pagehide", () => {
    activation++;
    geometry.close();
  });

  return {
    show,
    reset,
    warmMotion,
    warmBase,
    stopMotion: playback.stop,
    highlight: stage.highlight
  };
}

try {
  await start();
} catch (error) {
  console.error(error);
}
