import { formatDate } from "./date.js";

export { formatDate };

export const connectionFields = [
  { id:"host", type:"input-field", format:"text", validate:"ipv4", default:"127.0.0.1", variable:false },
  { id:"port", type:"input-field", format:"number", min:1, max:65535, step:1, default:8080, variable:false },
  { id:"source", type:"switch", default:"both", options:["both","native","action"].map(value => ({ value })) }
];

export function widgetFields(schema) {
  return [...flatten(schema.groups.filter(group => group.id !== "connection")), ...connectionFields];
}

export function flatten(groups) {
  function walk(fields) {
    return fields.flatMap(f => [f, ...walk(f.children?.fields ?? [])]);
  }
  return groups.flatMap(group => walk(group.fields));
}

const safePath = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;
const safeParts = new Set(["__proto__", "prototype", "constructor"]);
const scalar = v => typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));
const emptyChecks = new Set(["ifEmpty", "ifNotEmpty"]);
export const unaryOperators = new Set(["isTrue", "isFalse", ...emptyChecks]);
export const conditionOperators = new Set([
  "equals", "equalsIgnoreCase", "contains", "containsIgnoreCase", ...unaryOperators
]);

function isEmpty(value) {
  return value == null || (typeof value === "string" && !value.trim());
}

export function decodeCondition(token) {
  if (typeof token !== "string" || token.length > 720) {
    return;
  }
  try {
    const rule = JSON.parse(token);
    if (!Array.isArray(rule)) {
      return;
    }
    const [key, op, value] = rule;
    const unary = unaryOperators.has(op);
    if (validKey(key) && conditionOperators.has(op) && (unary || scalar(value))) {
      return { key, op, ...(unary ? {} : { value }) };
    }
  } catch {
    // Invalid URL rules leave the configured fallback in place.
  }
}

export function encodeCondition({ key, op, value }) {
  return JSON.stringify(unaryOperators.has(op) ? [key, op] : [key, op, value]);
}

export function evaluateCondition(actual, op, expected) {
  switch (op) {
    case "equals": return actual === expected;
    case "equalsIgnoreCase": return typeof actual === "string" && typeof expected === "string" && actual.toLowerCase() === expected.toLowerCase();
    case "contains": return typeof actual === "string" && typeof expected === "string" && actual.includes(expected);
    case "containsIgnoreCase": return typeof actual === "string" && typeof expected === "string" && actual.toLowerCase().includes(expected.toLowerCase());
    case "isTrue": return actual === true;
    case "isFalse": return actual === false;
    case "ifEmpty": return isEmpty(actual);
    case "ifNotEmpty": return scalar(actual) && !isEmpty(actual);
    default: return false;
  }
}

export function validKey(key) {
  return typeof key === "string" && key.length <= 240 && safePath.test(key) && !key.split(".").some(part => safeParts.has(part));
}

// A profile binding and an inline {key|format|zone} token share the same payload.
// Bare keys keep their original meaning. An explicit empty format requests raw text.
export function encodeTextBinding({ key, dateFormat, timeZone }) {
  if (dateFormat === undefined) {
    return key;
  }
  return key + "|" + dateFormat + (timeZone ? "|" + timeZone : "");
}

export function decodeTextBinding(token) {
  if (typeof token !== "string" || token.length > 720 || /[{}\u0000-\u001f]/.test(token)) {
    return;
  }
  const [key, dateFormat, timeZone, extra] = token.split("|");
  if (!validKey(key) || extra !== undefined || dateFormat?.length > 360 || timeZone?.length > 80) {
    return;
  }
  return { key, ...(dateFormat !== undefined && { dateFormat }), ...(timeZone && { timeZone }) };
}

export const textTokens = /\{([A-Za-z0-9_.-]+(?:\|[^{}|]*(?:\|[^{}|]*)?)?)\}/g;

function displayText(value, binding, defaultFormat) {
  const pattern = binding?.dateFormat ?? defaultFormat;
  if (pattern) {
    return formatDate(value, pattern, binding?.timeZone) || value;
  }
  return value;
}

export const canBindColor = field => field.type === "color" && field.variable !== false;
export function canBindChoice(field) {
  return field.variable === true && (field.type === "select" || field.type === "font");
}
const hexColor = value => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
const bindable = f => f.variable !== false && (f.type === "checkbox" || f.bindValue ||
  (f.type === "input-field" && f.format === "number") || canBindColor(f));
export function bindingAllowed(f, value) {
  if (f.variable === false) return false;
  if (canBindColor(f)) return hexColor(value);
  if (canBindChoice(f)) {
    return scalar(value) && f.options.some(option => option.value === String(value));
  }
  return f.type === "input-field" && f.format === "text" ? scalar(value) :
    f.type === "checkbox" ? scalar(value) || value === null :
    f.type === "input-field" && f.format === "number" ? typeof value === "number" : false;
}

export function readPath(obj, path) {
  if (typeof path !== "string" || path.length > 240 || !safePath.test(path)) return;
  for (const part of path.split(".")) {
    if (safeParts.has(part) || obj == null || typeof obj !== "object" || !Object.hasOwn(obj, part)) return;
    obj = obj[part];
  }
  return obj;
}

export function ipv4(value) {
  if (typeof value !== "string" || !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value.trim())) return undefined;
  const octets = value.trim().split(".").map(Number);
  return octets.every(n => n <= 255) ? octets.join(".") : undefined;
}

export function literal(f, value) {
  if (f.validate === "ipv4") return ipv4(value) ?? f.default;
  if (f.type === "checkbox") {
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
  } else if (f.type === "input-field" && f.format === "number") {
    if ((typeof value === "string" && value.trim() !== "") || typeof value === "number") {
      const n = Number(value);
      if (Number.isFinite(n)) return Math.max(f.min ?? -Infinity, Math.min(f.max ?? Infinity, f.step === 1 ? Math.round(n) : n));
    }
  } else if (f.type === "color") {
    if (hexColor(value)) return value.toLowerCase();
  } else if (f.options) {
    if (f.options.some(option => option.value === value)) return value;
  } else if (typeof value === "string") {
    // A clipped URL could point at a different destination.
    if (f.validate === "link" && value.length > 360) {
      return f.default;
    }
    return value.slice(0, 360);
  }
  return f.default;
}

export function decode(fields, params) {
  const values = Object.create(null), bindings = Object.create(null);
  for (const f of fields) {
    values[f.id] = literal(f, params.get(f.id));
    if (!bindable(f)) continue;
    const token = params.get("bind." + f.id);
    if (!token || token.length > 720) continue;
    if (f.bindValue) {
      const binding = decodeTextBinding(token);
      if (binding) {
        bindings[f.id] = binding;
      }
      continue;
    }
    if (f.type === "checkbox" && token.startsWith("[")) {
      const rule = decodeCondition(token);
      if (rule) {
        bindings[f.id] = rule;
      }
      continue;
    }
    const match = /^\{([A-Za-z0-9_.-]+)\}(?:=(true|false))?$/.exec(token);
    if (!match || !validKey(match[1]) || (match[2] && f.type !== "checkbox")) continue;
    bindings[f.id] = { key: match[1], ...(match[2] ? { equals: match[2] === "true" } : {}) };
  }
  return { values, bindings };
}

export function encode(fields, state, base) {
  const url = new URL(base);
  url.search = "";
  url.hash = "";
  for (const f of fields) {
    const value = literal(f, state.values[f.id]);
    if (value !== f.default) url.searchParams.set(f.id, String(value));
    const b = state.bindings[f.id];
    if (b && bindable(f)) {
      const token = f.bindValue ? encodeTextBinding(b) :
        b.op ? encodeCondition(b) : "{" + b.key + "}" + (typeof b.equals === "boolean" ? "=" + b.equals : "");
      url.searchParams.set("bind." + f.id, token);
    }
  }
  return url;
}

export function getVariable(schema, packet, key) {
  const definitions = schema.events?.[packet?.type]?.variables;
  if (definitions && Object.hasOwn(definitions, key)) {
    return readPath(packet.data, definitions[key].path);
  }
  if (key.startsWith("event.")) return readPath(packet?.data, key.slice(6));
}

export function resolve(fields, schema, state, packet) {
  const result = Object.create(null);
  for (const f of fields) {
    const value = state.values[f.id];
    const b = state.bindings[f.id];
    if (b) {
      const received = getVariable(schema, packet, b.key);
      if (b.op && f.type === "checkbox") {
        const canCheck = scalar(received) || emptyChecks.has(b.op);
        const matches = canCheck ? evaluateCondition(received, b.op, b.value) : value;
        result[f.id] = f.conditionGate ? value && canCheck && matches : matches;
      } else if (received != null && bindingAllowed(f, received) && !(f.fallbackOnEmpty && isEmpty(received))) {
        const bound = f.bindValue || canBindChoice(f) ? String(received) : received;
        result[f.id] = literal(f, typeof b.equals === "boolean" ? bound === b.equals : bound);
      } else {
        result[f.id] = value;
      }
    } else if (f.type === "input-field" && f.format === "text" && f.variable !== false && !f.bindValue) {
      result[f.id] = value.replace(textTokens, (token, payload) => {
        const binding = decodeTextBinding(payload);
        if (!binding) {
          return token;
        }
        const received = getVariable(schema, packet, binding.key);
        return scalar(received) ? displayText(String(received), binding).slice(0, 160) : token;
      }).slice(0, 500);
    } else result[f.id] = value;
    if (f.bindValue && b && (b.dateFormat || f.defaultDateFormat)) {
      result[f.id] = displayText(result[f.id], b, f.defaultDateFormat);
    }
  }
  return result;
}

// Both C# broadcast methods use General.Custom. Subscribe separately from
// Twitch so an Action-only connection never requests the native event too.
function subscriptionEvents(nativeEvents, source) {
  const events = source === "action" ? {} : { ...nativeEvents };
  if (source !== "native") {
    events.General = ["Custom"];
  }
  return events;
}

function receivePacket(protocol, frame, source) {
  if (frame?.event?.source !== "General" || frame.event.type !== "Custom") {
    return protocol.normalize(frame, source);
  }
  if (source === "native") {
    return null;
  }

  // BroadcastJson carries an object. BroadcastString can put the JSON
  // text in data.data. Only unwrap this known envelope, never user args.
  let payload = frame.data;
  if (payload && Object.hasOwn(payload, "data") && Object.keys(payload).length === 1) {
    payload = payload.data;
  }
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      // Other Actions can broadcast arbitrary text on the same connection.
      return null;
    }
  }
  // A custom broadcast must pass the widget's Action checks even in Both mode.
  return protocol.normalize(payload, "action");
}

export function connect({ host = "127.0.0.1", port, source, onPacket, onStatus, protocol }, Socket = globalThis.WebSocket) {
  const address = ipv4(host) ?? "127.0.0.1";
  const endpointPort = Number.isInteger(port) && port > 0 && port <= 65535 ? port : 8080;
  let socket, timer, stopped = false, retry = 1000;
  let generation = 0;
  function start() {
    const attempt = ++generation;
    onStatus("Connecting");
    try { socket = new Socket("ws://" + address + ":" + endpointPort + "/"); }
    catch { onStatus("Unavailable"); return; }
    const current = socket;
    current.addEventListener("open", () => {
      if (stopped || attempt !== generation) return;
      retry = 1000;
      onStatus("Connected");
      const events = subscriptionEvents(protocol.subscriptions, source);
      current.send(JSON.stringify({ request: "Subscribe", id: protocol.id, events }));
    });
    current.addEventListener("message", evt => {
      if (stopped || attempt !== generation || typeof evt.data !== "string" || evt.data.length > 65536) return;
      let frame;
      try { frame = JSON.parse(evt.data); } catch { return; }
      if (frame?.id === protocol.id && frame.status === "error") onStatus("Subscription rejected");
      const packet = receivePacket(protocol, frame, source);
      if (packet) onPacket(packet);
    });
    current.addEventListener("close", () => {
      if (stopped || attempt !== generation) return;
      onStatus("Offline");
      timer = setTimeout(start, retry);
      retry = Math.min(retry * 2, 10000);
    });
  }
  start();
  return () => {
    stopped = true;
    clearTimeout(timer);
    socket?.close();
  };
}
