# Signal Card demo

A static OBS overlay and reusable settings editor. No build step, CDN, or database is required. The complete demo schema is `demo/settings/settings.json`; both the widget and the editor read it.

## Start locally

1. In Streamer.bot, open **Servers/Clients → HTTP Server**. Replace the old `widgets` mapping to `public` with these mappings, pointing to folders in the checkout:

   | Path | Folder |
   | --- | --- |
   | `widgets/demo` | `demo` |
   | `widgets/common` | `.common` |

   Start the server on `127.0.0.1:7474` (or your configured port). The editor and overlay accept either `common` or `.common` as the HTTP path for shared files. The repository folder is always `.common`.
2. Open `http://127.0.0.1:7474/widgets/demo/settings/index.html`. Use **Copy link** and paste the URL into an OBS **Browser Source**. Give the source enough space for the card, such as 800 × 300. Don't enable **Local file** in OBS.
3. For live events, start Streamer.bot's separate WebSocket server and set its **IP address** and **Port** in the **Streamer.bot** section at the bottom of the settings panel. The defaults are `127.0.0.1` and `8080`. Keep both servers on loopback when OBS and Streamer.bot are on the same PC. For a trusted LAN deployment, enter the Streamer.bot machine's IPv4 address instead. The demo is a read-only WebSocket client and does not send Action requests or store a WebSocket password in the widget URL.

The default overlay waits for an event before showing its template; the editor starts with sample data. A message without tokens can render immediately.

The common editor shows the same checkerboard, play/pause, replay, seek and half-speed controls for every widget. The demo has no timed entrance or exit. Its content stays visible throughout the timeline, and any CSS or Web Animations on the card follow the playhead.

To preview without Streamer.bot, from the repository root, run `python -m http.server 7474 --bind 127.0.0.1` and open `http://127.0.0.1:7474/demo/settings/index.html`.

If you tested an earlier revision, update the checked-out branch and hard-refresh the settings page. The editor now loads standard `.js` modules; it does not depend on `.mjs` MIME handling. The event inspector and sample buttons are inside the collapsible **Streamer.bot** section.

## Try both event paths

- **Offline samples:** use **Test native** and **Test action** in the event inspector. These only set preview values; they never send an event to Streamer.bot or OBS.
- **Simulate:** select **Native** or **Both** and use **Simulate** on a supported Twitch Follow trigger in Streamer.bot. The widget listens for the native `Twitch.Follow` WebSocket event. A simulation may also run matching Actions, so use a non-disruptive testing setup.
- **Test Trigger:** create a separate test Action with a **Core → Test** trigger and an **Execute C# Code** sub-action. Paste the example below, select **Action** or **Both** in the editor, and use **Test Trigger**. Check **Event inspector** for the Action packet. This Action broadcasts only the explicitly selected arguments.

```csharp
using Newtonsoft.Json;

public class CPHInline
{
    public bool Execute()
    {
        CPH.TryGetArg("viewerName", out string viewerName);
        CPH.TryGetArg("isTest", out bool isTest);
        CPH.TryGetArg("points", out int points);
        var packet = new {
            type = "widgets.demo",
            args = new {
                viewerName = string.IsNullOrWhiteSpace(viewerName) ? "Morgan Lee" : viewerName,
                isTest,
                points
            }
        };
        CPH.WebsocketBroadcastString(JsonConvert.SerializeObject(packet));
        return true;
    }
}
```

**Both** accepts the native event and Action packet. If you also forward the same native event from a real Action, choose **Native** or **Action** to avoid handling it twice. Exact native simulations depend on the Streamer.bot version and available trigger types. **Event inspector** identifies the last source and shows the actual payload.

## Settings and bindings

- Each field has a stable ID, a type, a default, optional help, and an optional `previewTarget` pointing to an element in the overlay. A parent can declare nested `children.fields`; the pencil opens them when its visibility rule allows it.
- Right-click anywhere on a setting card to open the indented JSON picker beside it. Text accepts scalar values and numbers accept numeric bindings. A checkbox can use `equals`, `equalsIgnoreCase`, `contains`, `containsIgnoreCase`, `isTrue`, `isFalse`, `ifEmpty` or `ifNotEmpty`. The two empty checks treat absent fields, null and blank text as empty. Zero and false count as values. Other comparisons use the manual switch as a fallback for missing fields. Colors, fixed choices, and connection options show the data for reference only. The `{}` button also works with a keyboard on bindable controls.
- Named aliases such as `{viewerName}` can resolve different paths for native and Action events. Unmapped leaves use `{event.some.path}` and depend on the payload shape. A missing numeric or boolean binding falls back to the field's literal value; an unresolved text token stays visible so it is easy to spot.
- Export includes changed values and bindings only; it does not include the captured event. **Import** and **Reset** replace the editor state. The live preview and OBS use the same overlay page and schema.

Design references: [BeautifulUI](https://www.beautifului.dev/) for inspector, code panel, and fine-tune patterns; [n8n data mapping](https://docs.n8n.io/data/data-mapping/data-mapping-ui/) for the event picker; [Nutty's Now Playing](https://github.com/nuttylmao/nutty.gg/tree/main/now-playing) for URL-based widget settings. The editor uses native HTML controls and project code; no component library is bundled.

## Add a widget

Keep widgets beside `.common/` at the repository root:

```text
.common/
  settings/
    index.html
my-widget/
  index.html
  widget.js
  events.js       # For event-driven widgets
  widget.css
  settings/
    index.html
    settings.json
```

1. Use a URL-safe widget folder name such as `my-widget`, with letters, numbers, hyphens, or underscores. Copy the small `demo/settings/index.html` launcher into `my-widget/settings/` unchanged. It calls `startSettings()` for the current widget, while keeping the original settings URL in the address bar. The shared editor finds the adjacent JSON and overlay from the folder name. Change markup, styles, or editor logic in `.common/settings/` once to update every widget.
2. Put the complete schema in `my-widget/settings/settings.json`: a short `name`, widget-specific `groups` and `fields`, and `events` if needed. Use pretty-printed JSON. The shared connection fields are supplied by the common runtime; do not copy them into the JSON.
3. Build the new overlay's `index.html` and rendering code. Use `demo/widget.js` as a starting point for reading URL settings and preview messages. Match `previewTarget` on a field to a `data-target` in the overlay. For event-driven widgets, keep the subscription and event mapping in the widget’s `events.js` so the editor can use the same event format. Browser Sources may read their own `settings/settings.json`, but do not load scripts from the shared editor.
4. Keep the shared mapping and add `widgets/my-widget` for the new folder, then open `/widgets/my-widget/settings/index.html`. The shared scripts and styles need no copies.


## Editing the shared settings UI

Each widget launcher imports `.common/settings/settings.js` and calls `startSettings()`.
The launcher keeps the widget URL in the address bar. Its iframe loads `settings.css` and calls
`startEditor()` to load the editor once. No build step is required.

All internal files live under `.common/settings/assets/`:

- `editor/` contains the iframe page, link bar and editor wiring. Start in `editor.js` to follow changes from fields to the URL and preview.
- `model/` resolves widget resources, loads the schema and owns values, bindings and URL state.
- `ui/button/` owns normal, submit, icon and remove buttons. Their actions live in the features that use them.
- `ui/card/` combines the help rail, field, binding controls and optional dependent settings. `type/index.js` maps schema types to controls. Numeric fields share one input and scrubber. `type/number/variants.js` recognizes duration (s), percentages (%), speed (laps/s), multipliers (×) and pixel sizes (px). The schema defines bounds, step, unit and slider flag.
- `sidebar/` owns groups, the `binding/` picker, `connection/` controls and Event Inspector. `events/` composes built-in and custom profiles, their fields and effects.
- `preview/` owns the checkerboard, widget iframe, timeline and playback messages.
