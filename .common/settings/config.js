import { connectionFields } from "../runtime/config.js";
export * from "../runtime/config.js";

const presentation = {
  host:{ label:"IP", help:"IPv4 address of the Streamer.bot WebSocket server." },
  port:{ label:"Port", help:"Local Streamer.bot WebSocket port. This is separate from the HTTP server port." },
  source:{
    label:"Event source",
    help:"Both accepts native events and Action packets for this widget. Choose one if you forward the same event through an Action.",
    options:[{ value:"both", label:"Both" }, { value:"native", label:"Native" }, { value:"action", label:"Action" }]
  }
};
const connectionGroup = {
  id:"connection", label:"Streamer.bot", icon:"⌁",
  fields:connectionFields.map(field => ({ ...field, ...presentation[field.id] }))
};

export function settingsGroups(schema) {
  return [...schema.groups.filter(group => group.id !== "connection"), connectionGroup];
}
