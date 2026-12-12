import { createGroups } from "./groups.js";
import { fromMarkup } from "../ui/dom.js";
import { createEventInspector } from "./connection/inspector.js";

const markup = `
<aside class="inspector" aria-label="Widget settings">
  <div class="sidebar-head" id="sidebarHead">
    <nav id="groups" aria-label="Setting groups"></nav>
  </div>
  <div class="sidebar-content">
    <p id="notice" class="sr" role="status"></p>
    <div id="form">Loading settings…</div>
    <details id="connectionSettings" class="connection-settings">
      <summary>Streamer.bot <span class="status" id="socket" role="status">Offline</span></summary>
      <div class="connection-content">
        <div id="connectionFields"></div>
      </div>
    </details>
  </div>
</aside>
`;

// Keep the connection panel below the current widget group.
export function createLeftSide() {
  const element = fromMarkup(markup);
  const $ = (id) => element.querySelector("#" + id);
  const events = createEventInspector();
  $("connectionFields").after(events.element);

  function configure({ groups, renderField, renderEndpoint, beforeRender, highlight, renderExtra }) {
    const controlGroups = groups.filter((group) => group.id !== "connection");
    const connectionGroup = groups.find((group) => group.id === "connection");

    const renderGroups = createGroups(controlGroups, {
      nav: $("groups"),
      heading: $("sidebarHead"),
      form: $("form"),
      highlight,
      renderField,
      renderExtra,
      rerender: render
    });

    function render() {
      beforeRender();
      $("connectionSettings").hidden = !connectionGroup;
      renderGroups();
      const fields = connectionGroup?.fields ?? [];
      const endpoint = fields.filter((field) => field.id === "host" || field.id === "port");
      $("connectionFields").replaceChildren(
        renderEndpoint(endpoint),
        ...fields.filter((field) => !endpoint.includes(field)).map((field) => renderField(field))
      );
    }

    return render;
  }

  return {
    element,
    events,
    configure,
    addPreviewMode(control) {
      events.element.before(control);
    },
    tell(text) {
      $("notice").textContent = text;
    },
    setStatus(value) {
      $("socket").textContent = value;
      $("socket").dataset.connected = value === "Connected";
    },
    showError() {
      $("form").textContent = "Could not load widget settings.";
    }
  };
}
