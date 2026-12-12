import { el } from "../../ui/dom.js";
import { createInput } from "../../ui/card/type/index.js";
import { createSettingHelp } from "../../ui/card/help.js";

// Place the committed IP and port inputs in one endpoint card.
export function createWebSocketEndpoint(
  fields,
  { getValue, changeValue, syncSocket, highlight, openPicker }
) {
  const endpoint = el("fieldset", { className: "endpoint-card" });
  const row = el("div", { className: "endpoint-row" });
  const first = fields[0];
  if (first) {
    const help = createSettingHelp(
      { ...first, help: "IP and port of the Streamer.bot WebSocket server, not the HTTP server." },
      highlight
    );
    help.querySelector(".info-dot").setAttribute("aria-label", "About WebSocket endpoint");
    row.append(help);
  }
  const controls = fields.map((field) => {
    const { input } = createInput(field, {
      getValue: () => getValue(field.id),
      onChange: (value) => changeValue(field, value),
      onCommit: syncSocket
    });
    input.id = "field-" + field.id;
    const label = el("label", { textContent: field.label, htmlFor: input.id });
    label.dataset.endpointField = field.id;
    input.dataset.endpointField = field.id;
    row.append(label, input);
    return { field, input };
  });
  row.addEventListener("contextmenu", (event) => {
    const id = event.target.closest("[data-endpoint-field]")?.dataset.endpointField;
    const control = controls.find((entry) => entry.field.id === id) ?? controls[0];
    if (!control) {
      return;
    }
    event.preventDefault();
    openPicker(control.field, control.input, endpoint);
  });
  endpoint.append(el("legend", { textContent: "WebSocket endpoint" }), row);
  return endpoint;
}
