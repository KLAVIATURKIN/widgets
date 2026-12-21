import { button } from "../../ui/button/button.js";
import { fromMarkup } from "../../ui/dom.js";
import { renderEventJSON } from "../event-json.js";

const markup = `
<details id="eventTools" class="events">
  <summary>Event inspector</summary>
  <div class="event-content">
    <div class="checks"></div>
    <div class="event-label" id="eventLabel">Sample</div>
    <pre id="payload" class="event-json" tabindex="0" aria-label="Last event JSON"></pre>
  </div>
</details>
`;

// Show the latest packet and keep enabled event buttons stable across edits.
export function createEventInspector() {
  const element = fromMarkup(markup);
  const label = element.querySelector("#eventLabel");
  const payload = element.querySelector("#payload");

  const checks = element.querySelector(".checks");
  const eventButtons = new Map();

  return {
    element,
    setPreviewEvents(profiles, selectedId, play) {
      const enabled = profiles.filter((profile) => profile.enabled);
      for (const [id, control] of eventButtons) {
        if (enabled.some((profile) => profile.id === id)) {
          continue;
        }
        control.remove();
        eventButtons.delete(id);
      }
      if (!checks.classList.contains("event-preview-buttons")) {
        checks.replaceChildren();
        checks.classList.add("event-preview-buttons");
      }
      checks.hidden = !enabled.length;
      enabled.forEach(({ id, name }, index) => {
        let control = eventButtons.get(id);
        if (!control) {
          control = button(name, () => play(id));
          eventButtons.set(id, control);
        }
        if (control.textContent !== name) {
          control.textContent = name;
        }
        control.title = "Play " + name + " in the preview";
        control.setAttribute("aria-pressed", String(id === selectedId));
        if (checks.children[index] !== control) {
          checks.insertBefore(control, checks.children[index] ?? null);
        }
      });
    },
    onSample(samples, showPacket) {
      if (!samples) {
        checks.replaceChildren();
        checks.hidden = true;
        return;
      }
      checks.replaceChildren(
        button("Test native", () => showPacket(samples.native), { id: "nativeTest" }),
        button("Test action", () => showPacket(samples.action), { id: "actionTest" })
      );
    },
    showPacket(packet) {
      label.textContent = packet ? packet.source + " / " + packet.type : "No event received";
      renderEventJSON(payload, packet?.data);
    }
  };
}
