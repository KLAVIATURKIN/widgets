# alerts

Alerts is a transparent OBS Browser Source. Each event can show **Event**, **Details** and **QR profile** in that order. The full sequence takes 13 seconds. Follow starts with only **Event**. Sub and ReSub show **Event** and **Details**. Raid uses all three. Gift, Gift Bomb and Bits start disabled. Turning off a card removes its time and transition. A new event with at least one displayable card replaces the active alert.

## Set up

1. Map `widgets/alerts` to the repository's `alerts` folder and `widgets/common` to `.common` on the Streamer.bot HTTP Server.
2. Open [the settings page](http://127.0.0.1:7474/widgets/alerts/settings/index.html) using the host and port of your HTTP server.
3. Enable the Streamer.bot WebSocket server. In **Streamer.bot**, set **IP**, **Port** and **Event source**. The default endpoint is `ws://127.0.0.1:8080/`. The shared connection does not support a password.
4. Copy the Browser Source URL from the top of the editor into OBS. Leave **Local file** off and size the source to the scene. The widget is hidden until an enabled event arrives.

For a local preview without Streamer.bot, run `python -m http.server 7474 --bind 127.0.0.1` from the repository root and open [the local settings page](http://127.0.0.1:7474/alerts/settings/index.html). The preview, fonts and QR generator work offline. Remote avatars and Twitch GIFs use local fallbacks when offline.

## Configure an event

Open an event card with its pencil. Each event stores its own settings. The default top-right anchor sits 15 px from the top and 25 px from the right. The default outer sizes are 350 × 81 px for Event, 350 × 150 px for Details and 200 × 300 px for QR profile. Clear a dimension for automatic sizing.

- **Theme** controls how the card uses the accent. Expand it for the material, edge inset, corner radius, separate outer and inner transparency, entrance and exit direction and edge lights. Surface transparency leaves text, the event badge, avatar and QR opaque.
- **Corner radius** under **Theme** sets the outer radius in pixels. The edge lights follow the contour. Inner panels, detail cells and the event badge scale their corners with it. Set it to zero for square corners.
- **Accent** follows the selected theme until you choose a color. Use **Use theme color** to restore inheritance. An event binding takes priority when the packet contains a valid `#RRGGBB` value. Otherwise the manual color or theme applies.
- Expand **Font** to change size and weight. The four typefaces are bundled with the widget.
- **Position** pins the top left, center or right of the outer card while it changes size. Expand it to set the top offset. At either corner a second offset moves the card away from the selected side. Center ignores the saved side offset. When the source is small, the card and offsets scale together to fit the full sequence.

## Animated icons and Bits

The heart, stars, rocket and gifts follow the alert timeline. Pause, rewind or use half speed to inspect their motion.

Enable **Bits** in the event list, then open **Bits → Twitch Cheermotes**. The widget reads `args.bits` from an Action packet or `bits` from the native Cheer event data. Editing a detail cell does not change the icon.

The default [Twitch Cheer](https://dev.twitch.tv/docs/api/reference/bits) GIFs start at 1 (gray), 100 (purple), 1,000 (teal), 5,000 (blue), 10,000 (red) and 100,000 (gold) Bits. Set a minimum for each colored GIF or enter zero to skip it. The highest minimum reached wins. If two minimums match, the higher original Twitch tier wins. Gray covers smaller positive amounts.

Only the selected GIF loads from Twitch. The editor follows the timeline when the browser can decode its frames. Otherwise the GIF plays independently, as in OBS. A local animated diamond appears if the amount is missing or invalid, the GIF cannot load or **Twitch Cheermotes** is off.

## Choose the cards

Below **Position**, switch **Event**, **Details** and **QR profile** on or off for this event. Expand each switch with its pencil. Turning off **Details** takes the compact event straight to the QR profile. Turning off **Event** starts the alert on the next enabled card. Turning off all three silences the event and disables the preview controls. Settings and bindings survive these changes.

- **Nickname** and **Avatar URL** share one value and one binding across the three cards of this event. Edit either field in any card. An available bound value takes precedence over typed text. Empty fields use the sender's details from the event. If the image is missing or fails to load, the widget tries the default Twitch avatar and then a bundled fallback.
- Each card has independent **Width** and **Height** fields in pixels. These specify the outer size, including the edge inset. Clear either field to restore **Auto** for that dimension. Automatic height follows the number of visible detail rows. At a fixed height the grid fits inside the available space. The QR stays square.
- Under **QR profile**, choose **QR reveal** and enter or bind a **QR link**, **Date** and **ID**. Use a complete HTTP or HTTPS link of up to 360 characters. An empty link uses the sender's Twitch login. Anonymous events and events without a valid destination skip this card. Longer links may move the avatar next to the nickname to keep the code scannable.
- Expand **Details → Detail cells** to configure **2 cells** or **4 cells**. Each cell has a **Title** and a **Value**. Type either one or bind it to a field from the latest event. Click **{}** or right-click the setting to open the picker. A string, number or boolean can supply the value. The text you type is the fallback for a missing or incompatible field. Choose **Remove binding** for fixed text.

Switching back to two cells preserves the second row's settings. When the count itself is bound, the editor exposes both rows so you can prepare either layout. Other settings with **{}** also support bindings. Choice values must match the option keys in [settings.json](../../alerts/settings/settings.json), such as `top-right`, `porcelain` or `4`.

## Format dates in text bindings

The event inspector and the binding picker use the same colors. ISO dates are mint green, other strings blue, numbers peach, booleans purple and `null` gray. Hover over a value in the inspector to see its type. The inspector keeps the full JSON available for copying. Each text setting can use a different format for the same timestamp. For example, show the full date in **Details → Detail cells → Value** and just the month and year in **QR profile → Date**.

1. Right-click a text setting or click **{}**. Select a green date in the JSON. The sample includes `args.createdAt` and `args.targetPreviousActive`.
2. Choose or type a **Date format**, such as `YYYY-MM-DD HH:mm:ss` or `DD.MM.YYYY`. The preview uses the selected event value.
3. Leave **Time zone** empty to keep the source time. Enter `UTC`, a fixed offset such as `+05:30`, or a region such as `Europe/Warsaw` to follow its daylight saving rules. Only timestamps with `Z` or an explicit offset change zones.
4. Click **Apply** to save the formatted binding or **Use original** to display the original string. Reopen the picker to edit the binding.

**QR profile → Date** defaults to `{event.args.createdAt}` with the format `MM.YYYY`. If that field is missing, Alerts uses your typed fallback or the account creation date when available.

Use `YYYY` or `YY` for the year, `MM` for the month, `DD` for the day, `HH` for the 24-hour clock, `mm` for minutes, `ss` for seconds and `SSS` for milliseconds. The date portion also accepts `YYYY-mm-DD`. Plain text labels stay as entered.

| Timestamp | Date format | Time zone | Display |
| --- | --- | --- | --- |
| `2026-12-16T22:17:15.766979+01:00` | `YYYY-MM-DD HH:mm:ss` | `UTC` | `2026-12-16 21:17:15` |
| `2023-02-04T18:33:04Z` | `DD.MM.YYYY HH:mm` | `Europe/Warsaw` | `04.02.2023 19:33` |

Scrub to the corresponding card to check the layout. Copy the updated URL into OBS. The URL stores each binding’s format and time zone without including the event data.

## Add a wide message

1. Under **Details → Detail cells**, turn on **Wide message**. This adds a full-width row below the two or four cells. It displays up to three lines and takes up no space when the text is blank.
2. Expand **Wide message** and use **{}** next to **Message** to select the text. Follow uses `args.broadcasterDescription` when you enable Details. Other events use `args.message` by default. You can type a fallback for missing or blank text, or remove the binding to use fixed text.
3. For optional visibility rules, use **{}** on the **Wide message** switch. Select a JSON field, choose **ifNotEmpty** or **ifEmpty** and click **Apply**. The condition and displayed text can use different fields. Applying a rule enables the switch. Switching it off keeps the rule but hides the row.

For example, use **ifNotEmpty** on `args.message` to show a viewer's message only when provided. For a notice when a message is missing, choose **ifEmpty** and type fallback text. Missing fields, null and whitespace-only strings count as empty. Zero and false count as values.

## Preview

The shared preview starts paused on Details when available, otherwise on the first enabled card. The checkerboard is visible only in settings. Open an enabled event card to inspect its sample, or click its name in **Streamer.bot → Event inspector** to play it from the start. The inspector also shows incoming packets, including disabled events. Only enabled events trigger playback.

Drag the timeline to pause on any frame. Use the play/pause and replay icons or **0.5×** to review transitions. Editing a setting preserves the current time. Changing the set of cards while paused selects a visible frame in the new sequence. The editor loops the preview and sends no test events to OBS. The copied URL contains only settings and binding keys. The clock, sample data and incoming packets stay in the editor.

## Send events

### Forward multiple triggers with one Action

1. In Alerts settings, set **Streamer.bot → Event source** to **Action** and copy the updated Browser Source URL into OBS. This prevents a second alert from the native feed. **Action** is the default for Alerts. **Both** accepts Action packets and native Twitch events. **Native** alone accepts Twitch Follow, Sub, ReSub, Raid, GiftSub, GiftBomb and Cheer.
2. In Streamer.bot, create one Action and add the events you want to its **Triggers** list. Each trigger runs the same code. Add any sub-actions that supply extra fields before the sender.
3. Under **Sub-Actions**, add **Core → C# → Execute C# Code**. Replace the editor contents with the code below and click **Save and Compile**.

The sender copies the entire [argument stack](https://docs.streamer.bot/api/csharp/guide/variables) at that point in the run. Trigger variables and arguments added by earlier sub-actions keep their original keys under `args`. Numbers, booleans, arrays and nested objects retain their JSON types. Global variables are included only if you first load them into the Action.

Streamer.bot sends [custom broadcasts](https://streamerbot.github.io/client/guide/custom-events) through `General.Custom`. The editor and OBS source subscribe automatically in **Action** and **Both** modes. Other WebSocket clients can receive these arguments too. Use a dedicated Action and keep tokens, passwords and private data out of its arguments.

```csharp
using System;
using System.Collections.Generic;
using Newtonsoft.Json;

public class CPHInline
{
    public bool Execute()
    {
        var packet = new
        {
            type = "widgets.alerts",
            eventName = AlertName(),
            args = new Dictionary<string, object>(args)
        };

        string json;
        try
        {
            json = JsonConvert.SerializeObject(packet);
        }
        catch (JsonException)
        {
            CPH.LogWarn("Alerts could not serialize the Action arguments.");
            return false;
        }

        // The widget ignores WebSocket frames longer than 65,536 characters.
        if (json.Length > 65536)
        {
            CPH.LogWarn("Alerts packet exceeds 65,536 characters. Check the Action arguments.");
            return false;
        }

        CPH.WebsocketBroadcastString(json);
        return true;
    }

    private string AlertName()
    {
        string source = CPH.GetEventType().ToString();
        switch (source)
        {
            case "TwitchFollow":   return "Follow";
            case "TwitchSub":      return "Sub";
            case "TwitchReSub":    return "ReSub";
            case "TwitchRaid":     return "Raid";
            case "TwitchGiftSub":  return "Gift";
            case "TwitchGiftBomb": return "Gift Bomb";
            case "TwitchCheer":    return "Bits";
            case "TwitchRewardRedemption":
                if (CPH.TryGetArg("rewardName", out string reward) &&
                    !string.IsNullOrWhiteSpace(reward) && reward.Trim().Length <= 64)
                {
                    return reward.Trim();
                }
                break;
        }
        return source;
    }
}
```

### Match the event and bind its fields

With the settings page open, fire one of the configured triggers. Open **Streamer.bot → Event inspector** and find `eventName` and the fields under `args`. Use **{}** next to a setting to bind a field. Action keys can differ from native WebSocket keys, so check existing bindings against a real packet.

For a quick check, use **Test Trigger** on Twitch Follow. The inspector should show **Action / widgets.alerts** with `eventName` set to `Follow`. It displays the decoded packet from `General.Custom`. Both `CPH.WebsocketBroadcastString(json)` and `CPH.WebsocketBroadcastJson(json)` work. Call only one per alert. If the inspector still shows a sample after updating, reload the settings page without cache and check the WebSocket endpoint and **Event source**. Copy the current URL into OBS and refresh the Browser Source.

When a Follow packet includes `args.user` and `args.userName`, Alerts can use them for the display name and Twitch login. If you enable Details for Follow, the first cell shows `args.actionQueuedAt` as `HH:mm`. The second starts with the fixed text `326`. To show a channel name, bind it to `args.broadcastUser` instead. Queue time can differ from the actual follow time.

- The seven Twitch events in the switch use the built-in cards automatically.
- For a Twitch reward, use **Add event** and enter its title, for example `Golden Reward`.
- Other triggers use the [event type](https://docs.streamer.bot/api/csharp/enums/event-type), for example `TwitchStreamOnline`. Copy the received `eventName` into **Add event**. You can add triggers without editing the C# code.

Alerts matches names case-insensitively and supports up to 16 custom events. Enable the matching card and update the OBS URL after changing settings.

### Example packet

This shortened example shows the packet format. A real broadcast includes all arguments available when the code runs. The fields below are examples you can supply in earlier sub-actions.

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
