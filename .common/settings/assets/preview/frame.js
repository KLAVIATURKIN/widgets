import { fromMarkup } from "../ui/dom.js";

const markup = `
<section class="canvas" aria-label="Live preview">
  <iframe id="preview" title="OBS Browser Source preview"></iframe>
</section>
`;

// Accept ready messages only from this widget iframe on the same origin.
export function createPreviewView() {
  const element = fromMarkup(markup);
  const frame = element.querySelector("iframe");
  function post(message) {
    frame.contentWindow?.postMessage({ channel: "signal-preview", ...message }, location.origin);
  }

  function load(widgetURL, onReady) {
    addEventListener("message", (event) => {
      if (
        event.origin !== location.origin ||
        event.source !== frame.contentWindow ||
        event.data?.channel !== "signal-preview" ||
        event.data.kind !== "ready"
      ) {
        return;
      }
      onReady();
    });
    const url = new URL(widgetURL);
    url.searchParams.set("preview", "1");
    frame.src = url.href;
  }

  return { element, load, post };
}
