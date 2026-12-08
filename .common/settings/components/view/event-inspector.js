import { fromMarkup } from "../dom.js";
import { samples } from "../../config.js";

const markup = `
<details id="eventTools" class="events">
  <summary>Event inspector</summary>
  <div class="event-content">
    <div class="checks"><button type="button" id="nativeTest">Test native</button><button type="button" id="actionTest">Test action</button></div>
    <div class="event-label" id="eventLabel">Sample</div>
    <pre id="payload" tabindex="0" aria-label="Last event JSON"></pre>
  </div>
</details>
`;

export function createEventInspector() {
  const element = fromMarkup(markup);
  const label = element.querySelector("#eventLabel");
  const payload = element.querySelector("#payload");

  return {
    element,
    hideSampleButtons() { element.querySelector(".checks").hidden = true; },
    onSample(showPacket) {
      element.querySelector("#nativeTest").addEventListener("click", () => showPacket(samples.native));
      element.querySelector("#actionTest").addEventListener("click", () => showPacket(samples.action));
    },
    showPacket(packet) {
      label.textContent = packet.source + " / " + packet.type;
      payload.textContent = JSON.stringify(packet.data, null, 2);
    }
  };
}
