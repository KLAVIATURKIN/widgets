# glowo

A transparent OBS Browser Source with a soft, rounded glow and optional moving highlights along the screen edges. The center stays transparent except during the optional entrance wave. Effects are configured per event and there is no build step.

## Set up

1. Map `widgets/glowo` to the repository's `glowo` folder in the Streamer.bot HTTP Server. Keep `widgets/common` mapped to `.common`.
2. Open `http://127.0.0.1:7474/widgets/glowo/settings/index.html` (adjust for your HTTP server). Copy the Browser Source URL from the top of the editor. In OBS, give the source the same width and height as the canvas, then align it to the full canvas. Leave **Local file** off.
3. Enable the separate Streamer.bot WebSocket server. Set **IP**, **Port** and **Event source** at the bottom of the settings panel. Use loopback when OBS and Streamer.bot share the same PC. No WebSocket password is stored in the URL or supported by this widget.

The shared settings preview starts paused on the first enabled event. Use the play/pause and replay icons, drag the timeline to inspect a frame, or select **0.5×**. The timeline follows the selected event's **Duration**. Changing the duration keeps the same relative position. Scrubbing back restores the entrance, dimming mask and motion at that instant. The checkerboard belongs to the editor only.

An enabled event received from Streamer.bot applies to the preview and updates the **Event inspector**. A disabled event can still be inspected but does not play. Click an enabled event by name in the inspector to preview it with sample JSON. This sends nothing to Twitch, OBS or Streamer.bot. The preview clock stays out of the OBS URL.

Each event has a **Dimming** switch. By default, it adds a black layer at 15% opacity behind the glow. Use the pencil on **Dimming** to set its opacity and color. The layer follows the entrance in the preview and OBS. **Fade** fades it in, while **Wave** reveals it inside the expanding circle. It fades out with the glow. Only changed values are stored in the URL (for example, `raid.dimming=false&raid.dimming-opacity=25`).

## Choose an entrance

Open an event card, then expand **Type → Soft → Entrance**. **Fade** is the original entrance and remains the default. **Wave** expands a softer ring in the glow color and reveals the edge halo as the two meet. Under **Wave**, choose **Origin**: the center, one of the four side midpoints, or one of the four corners. Side and corner waves start just offscreen. This entrance is separate from the moving **Wave** effect.

**Speed** is independent for each entrance. Fade keeps its original 1× speed, and Wave defaults to 0.27× (about 0.8 seconds with the default event duration). Speed starts at 0.01× in 0.01 increments; the entrance cannot extend past the event's hold and exit time.

For Wave, **Width** defaults to 22% of the shorter side and **Brightness** to 10% of the main glow. These settings affect the ring only, not the dimming boundary or the final glow. Set Brightness to 0% to keep the circular reveal without the ring. Example: `raid.entrance=wave&raid.entrance-origin=top-left&raid.entrance-wave-speed=0.5`.

## Add motion

Open an event card, then expand **Type**. **Soft** is the base look, and **Color** still controls the entire halo. Use **Add effect** to send up to five moving swells through the same halo. Each event has its own limit, set by `eventProfiles.effectList.maxItems` in `glowo/settings/settings.json`. The underlying contour stays in place.

- **Drift** keeps several highlights moving. Set their count, width, and speed.
- **Wave** sends two waves from the same start in opposite directions and fades them as they meet. Set width, depth, and speed.
- **Sweep** sends one highlight around the perimeter and fades it at the end of one lap. Set width, depth, speed, and direction (clockwise by default).

Each swell changes the halo’s brightness and depth as it passes. The leading edge rounds a corner first and the tail follows, without a separate spotlight drawn on top.

Each effect inherits the glow color until you set or bind a different **Highlight color**. That color blends with the base glow and with other effects where they overlap. Use **Use glow color** to clear the manual override.

Each motion layer picks a random place to start around the perimeter every time its event plays. The two halves of the Wave effect share one starting point. Speed is measured in laps per second; a short event can end before a long pass completes. Use the timeline to check timing and speed. The settings stay readable in the URL, e.g. `raid.effect.1.type=sweep&raid.effect.1.direction=counterclockwise`.

## Use events

- **Native:** use Twitch Follow, Sub, ReSub and incoming Raid. Use Streamer.bot's simulation tools if available for your version.
- **Action:** use a **Test** trigger or your own trigger with an **Execute C# Code** action. Select **Add event**, name it `Golden Reward`, then use the same name in the packet below. Built-in names such as `Raid` work with Action packets too. Names are matched case-insensitively. A card's switch controls whether that event appears in OBS.
- **Both:** accepts both sources. Choose one instead if you also forward the same native event from a Streamer.bot Action and want to avoid handling it twice. A new enabled event replaces an in-progress glow rather than stacking over it.

```csharp
using Newtonsoft.Json;

public class CPHInline
{
    public bool Execute()
    {
        CPH.WebsocketBroadcastString(JsonConvert.SerializeObject(new {
            type = "widgets.glowo",
            eventName = "Golden Reward",
            args = new { color = "#FFD28C" }
        }));
        return true;
    }
}
```

In **Action** and **Both** modes the editor and OBS source subscribe to [General.Custom](https://streamerbot.github.io/client/guide/custom-events). Use **Test Trigger** and check **Event inspector** for **Action / widgets.glowo**. The sender can use either `CPH.WebsocketBroadcastString` or `CPH.WebsocketBroadcastJson`. Glowo only accepts Action packets with `type` set to `widgets.glowo`. When reusing the Alerts sender, change the type for the Glowo broadcast.

Open an event card, then right-click **Color**, **Dimming color**, or the **Highlight color** inside an effect and select a hexadecimal value in the packet (for the example above, `args.color`). Each color can bind to a different value. The binding menu shows the same packet as the Event inspector. Use a matching event or test button to inspect the fields that event provides. The binding only accepts `#RRGGBB`; the color you set in the card is the fallback for missing or invalid values. Custom cards, their settings, and bindings are saved as separate URL parameters, for example `raid.color=%23ffd28c&raid.depth=18&bind.raid.color=event.args.color&custom-1.name=Golden+Reward`. The widget reads these parameters and resolves bindings itself. Unchanged values and captured payloads are not included. Older URLs with an `eventProfiles` parameter still work and are rewritten in the readable format when copied from settings.

For an offline check, run `python -m http.server 7474 --bind 127.0.0.1` from the repository root and open `http://127.0.0.1:7474/glowo/settings/index.html`.

## Code map

Start at `glowo/index.js` to follow an event from Streamer.bot or the editor through preparation, entrance, playback and fade-out. The widget keeps its launcher and full schema in `glowo/settings/`. Runtime modules live in `glowo/assets/`:

- `events/` matches native and named events, reads URL profiles and resolves bindings.
- `preview/` accepts configuration and highlight messages from the editor.
- `animation/` controls the entrance wave, opacity timeline and frame loop.
- `effects/` defines Drift, Wave and Sweep motion along the perimeter, separate from the entrance wave.
- `render/` paints the layers, prepares geometry in a worker and runs the optional WASM kernel.
- `styles/` positions the layers and styles preview highlights.

## Experimental CPU WebAssembly renderer

JavaScript handles timing, settings and Streamer.bot events. An optional WebAssembly SIMD kernel computes the moving halo on the CPU, including the entrance ring while effects are active. It reuses prepared geometry between alerts and does not use WebGL or WebGPU. A Wave without moving effects uses JavaScript alone. If the WASM asset is unavailable or incompatible, the widget renders the effects in JavaScript too.

The checked-in binary runs without a build step in OBS. To regenerate it, run `sh glowo/assets/render/wasm/build.sh` with Clang 19 and `wasm-ld` on your PATH. JavaScript reads the binary as bytes, so it does not require the HTTP server to advertise a WebAssembly-specific MIME type.

Run `npm --prefix .common test` from the repository root to discover and run the entire suite under `.common/tests/`, including `shared/`, `demo/` and `glowo/`.
