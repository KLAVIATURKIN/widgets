import { connectionFields, flatten } from "../../../runtime/config.js";
import { resourcesFor } from "./resources.js";

const presentation = {
  host: { label: "IP", help: "IPv4 address of the Streamer.bot WebSocket server." },
  port: {
    label: "Port",
    help: "Local Streamer.bot WebSocket port. This is separate from the HTTP server port."
  },
  source: {
    label: "Event source",
    help: "Both accepts native events and Action packets for this widget. Choose one if you forward the same event through an Action.",
    options: [
      { value: "both", label: "Both" },
      { value: "native", label: "Native" },
      { value: "action", label: "Action" }
    ]
  }
};
const connectionGroup = {
  id: "connection",
  label: "Streamer.bot",
  icon: "⌁"
};

export function settingsGroups(schema) {
  const fields = connectionFields(schema).map(field => ({ ...field, ...presentation[field.id] }));
  return [...schema.groups.filter(group => group.id !== "connection"), { ...connectionGroup, fields }];
}

// Validate all nested field IDs before a sidebar or socket uses the schema.
export function describeSettings(schema, adapter = {}) {
  const groups = settingsGroups(schema);
  const fields = flatten(groups);
  const ids = new Set(fields.map((field) => field.id));
  if (ids.size !== fields.length) {
    throw new Error("Duplicate setting IDs");
  }

  const model = adapter.createEventProfiles?.(schema);
  return {
    schema,
    groups,
    fields,
    model,
    protocol: model?.protocol ?? adapter.protocol,
    samples: adapter.samples
  };
}

// A widget supplies data and its optional event adapter, never editor markup.
export async function loadSettings(href) {
  const { widget, schema: schemaURL, eventModule } = resourcesFor(href);
  const response = await fetch(schemaURL);
  if (!response.ok) {
    throw new Error("Could not read settings.json");
  }
  const schema = await response.json();
  const hasEvents = schema.eventProfiles || Object.keys(schema.events ?? {}).length > 0;
  const adapter = hasEvents ? await import(eventModule) : {};
  return { widgetURL: widget, ...describeSettings(schema, adapter) };
}
