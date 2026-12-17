# alerts

Alerts is a transparent OBS Browser Source. Each event can show **Event**, **Details** and **QR profile** in that order. All three are on by default and play for 13 seconds in total. Turning off a card removes its time and transition. A new event with at least one displayable card replaces the active alert.

## Set up

1. Map `widgets/alerts` to the repository's `alerts` folder and `widgets/common` to `.common` on the Streamer.bot HTTP Server.
2. Open [the settings page](http://127.0.0.1:7474/widgets/alerts/settings/index.html) using the host and port of your HTTP server.
3. Enable the Streamer.bot WebSocket server. In **Streamer.bot**, set **IP**, **Port** and **Event source**. The default endpoint is `ws://127.0.0.1:8080/`. The shared connection does not support a password.
4. Copy the Browser Source URL from the top of the editor into OBS. Leave **Local file** off and size the source to the scene. The widget is hidden until an enabled event arrives.

For a local preview without Streamer.bot, run `python -m http.server 7474 --bind 127.0.0.1` from the repository root and open [the local settings page](http://127.0.0.1:7474/alerts/settings/index.html). The preview, fonts and QR generator work offline.

## Configure an event

Open an event card with its pencil. Each event stores its own settings.

- **Theme** controls how the card uses the accent. Expand it for the material, edge inset, corner radius, separate outer and inner transparency, entrance and exit direction and edge lights. Surface transparency leaves text, the event badge, avatar and QR opaque.
- **Corner radius** under **Theme** sets the outer radius in pixels. The edge lights follow the contour. Inner panels, detail cells and the event badge scale their corners with it. Set it to zero for square corners.
- **Accent** follows the selected theme until you choose a color. Use **Use theme color** to restore inheritance. An event binding takes priority when the packet contains a valid `#RRGGBB` value. Otherwise the manual color or theme applies.
- Expand **Font** to change size and weight. The four typefaces are bundled with the widget.
- **Position** pins the top left, center or right of the outer card while it changes size. Expand it to set the top offset. At either corner a second offset moves the card away from the selected side. Center ignores the saved side offset. When the source is small, the card and offsets scale together to fit the full sequence.

## Choose the cards

Below **Position**, switch **Event**, **Details** and **QR profile** on or off for this event. Expand each switch with its pencil. Turning off **Details** takes the compact event straight to the QR profile. Turning off **Event** starts the alert on the next enabled card. Turning off all three silences the event and disables the preview controls. Settings and bindings survive these changes.

- **Nickname** and **Avatar URL** share one value and one binding across the three cards of this event. Edit either field in any card. An available bound value takes precedence over typed text. Empty fields use the sender's details from the event. If the image is missing or fails to load, the widget tries the default Twitch avatar and then a bundled fallback.
- Each card has independent **Width** and **Height** fields in pixels. These specify the outer size, including the edge inset. Clear either field to restore **Auto** for that dimension. Automatic height follows the number of visible detail rows. At a fixed height the grid fits inside the available space. The QR stays square.
- Under **QR profile**, choose **QR reveal** and enter or bind a **QR link**, **Date** and **ID**. Use a complete HTTP or HTTPS link of up to 360 characters. An empty link uses the sender's Twitch login. Anonymous events and events without a valid destination skip this card. ISO dates display as month and year. Other date labels display as entered. Longer links may move the avatar next to the nickname to keep the code scannable.
- Expand **Details → Detail cells** to configure **2 cells** or **4 cells**. Each cell has a literal **Title** and a **Value**. Click **{}** next to a value or right-click its setting to pick a field from the latest event. A string, number or boolean can supply the value. The text you type is the fallback for a missing or incompatible field. Choose **Remove binding** for fixed text.

Switching back to two cells preserves the second row's settings. When the count itself is bound, the editor exposes both rows so you can prepare either layout. Other settings with **{}** also support bindings. Choice values must match the option keys in [settings.json](../../alerts/settings/settings.json), such as `top-right`, `porcelain` or `4`.

## Add a wide message

1. Under **Details → Detail cells**, turn on **Wide message**. This adds a full-width row below the two or four cells. It displays up to three lines and takes up no space when the text is blank.
2. Expand **Wide message** and use **{}** next to **Message** to select the text. Action packets use `args.message` by default. You can type a fallback for missing or blank text, or remove the binding to use fixed text.
3. For optional visibility rules, use **{}** on the **Wide message** switch. Select a JSON field, choose **ifNotEmpty** or **ifEmpty** and click **Apply**. The condition and displayed text can use different fields. Applying a rule enables the switch. Switching it off keeps the rule but hides the row.

For example, use **ifNotEmpty** on `args.message` to show a viewer's message only when provided. For a notice when a message is missing, choose **ifEmpty** and type fallback text. Missing fields, null and whitespace-only strings count as empty. Zero and false count as values.

## Preview

The shared preview starts paused on Details when available, otherwise on the first enabled card. The checkerboard is visible only in settings. Open an enabled event card to inspect its sample, or click its name in **Streamer.bot → Event inspector** to play it from the start. The inspector also shows incoming packets, including disabled events. Only enabled events trigger playback.

Drag the timeline to pause on any frame. Use the play/pause and replay icons or **0.5×** to review transitions. Editing a setting preserves the current time. Changing the set of cards while paused selects a visible frame in the new sequence. The editor loops the preview and sends no test events to OBS. The copied URL contains only settings and binding keys. The clock, sample data and incoming packets stay in the editor.

## Send events

**Native** accepts Twitch Follow, Sub, ReSub, Raid, GiftSub, GiftBomb and Cheer. **Action** accepts Streamer.bot broadcasts of type `widgets.alerts`. **Both** is the default. Choose a single source if you forward native events through an Action.

Use **Add event** to create a named Action profile, for example `Golden Reward`. Up to 16 custom events are available. Names match case-insensitively. An Action can also target a built-in card by name, such as `Raid`. Broadcast this JSON with `CPH.WebsocketBroadcastString` from a Streamer.bot Action.

```json
{
  "type": "widgets.alerts",
  "eventName": "Golden Reward",
  "args": {
    "login": "twitch",
    "displayName": "Twitch",
    "userId": "12874632",
    "amount": 125,
    "message": "Bonus round",
    "color": "#FFD28C",
    "reward": {
      "streak": 7,
      "level": "Gold"
    }
  }
}
```

The first two custom values use `args.amount` and `args.message` by default. To try four cells, choose **4 cells**, set the last two titles to **Streak** and **Level**, then bind the values to `args.reward.streak` and `args.reward.level`. Bind **Accent** to `args.color`. The resulting URL includes parameters such as `custom-1.details=4` and `bind.custom-1.value-3=event.args.reward.streak`.

By default, the QR points to the Twitch channel identified by `login`. To include a profile image or the month the account was created, supply an HTTPS `profileImageUrl` or an ISO `accountCreatedAt` in `args`. Missing metadata is omitted. For a custom destination, include a field such as `args.reward.url` in your Action and bind **QR link** to that field. The widget generates the QR locally.

## Tests

From the repository root run `npm --prefix .common test`. The tests cover event routing, settings URLs, JSON bindings, playback, geometry and QR encoding. No build step is required.

### Check frame pacing

With the HTTP server running, open the [timing test](http://127.0.0.1:7474/widgets/common/tests/alerts/benchmark.html) in a separate OBS Browser Source at your scene size and frame rate. For the repository-root HTTP server use [this local path](http://127.0.0.1:7474/.common/tests/alerts/benchmark.html). Keep the source visible while the three 13-second samples run. Reload to repeat. The test reuses the renderer and sample data without opening a WebSocket. The normal widget and settings page load no profiling code.

The results show the mean rate of animation callbacks, the 95th percentile of intervals and synchronous draw times, gaps over 25 ms, and one-time setup cost. At 60 fps a frame lasts about 16.7 ms. The callback rate depends on the host. Draw time excludes asynchronous painting, compositing and encoding. Use OBS Stats to check actual output under your usual scene load.
