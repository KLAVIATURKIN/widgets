import { button, fromMarkup } from "../dom.js";
import { createEventInspector } from "./event-inspector.js";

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

export function createLeftSide() {
  const element = fromMarkup(markup);
  const $ = id => element.querySelector("#" + id);
  const events = createEventInspector();
  $("connectionFields").after(events.element);

  function configure({ groups, renderField, renderEndpoint, beforeRender, highlight, renderExtra }) {
    const controlGroups = groups.filter(group => group.id !== "connection");
    const connectionGroup = groups.find(group => group.id === "connection");
    let activeGroup = controlGroups[0]?.id;

    function render() {
      beforeRender();
      $("connectionSettings").hidden = !connectionGroup;
      $("sidebarHead").hidden = controlGroups.length < 2;
      $("groups").replaceChildren(...controlGroups.map(group => {
        const tab = button(group.label, () => {
          activeGroup = group.id;
          highlight(undefined);
          render();
          $("groups").querySelector('[aria-pressed="true"]')?.focus();
        });
        tab.setAttribute("aria-pressed", group.id === activeGroup);
        return tab;
      }));
      $("form").replaceChildren(...(controlGroups.find(group => group.id === activeGroup)?.fields ?? []).map(renderField));
      if (renderExtra) $("form").append(renderExtra());
      const fields = connectionGroup?.fields ?? [];
      const endpoint = fields.filter(field => field.id === "host" || field.id === "port");
      $("connectionFields").replaceChildren(renderEndpoint(endpoint), ...fields.filter(field => !endpoint.includes(field)).map(renderField));
    }

    return render;
  }

  return {
    element, events, configure,
    addPreviewMode(control) { events.element.before(control); },
    tell(text) { $("notice").textContent = text; },
    setStatus(value) {
      $("socket").textContent = value;
      $("socket").dataset.connected = value === "Connected";
    },
    showError() { $("form").textContent = "Could not load widget settings."; }
  };
}
