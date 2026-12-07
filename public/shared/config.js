export function flatten(groups) {
  function walk(fields) {
    return fields.flatMap(f => [f, ...walk(f.children?.fields ?? [])]);
  }
  return groups.flatMap(group => walk(group.fields));
}

const safePath = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;
const safeParts = new Set(["__proto__", "prototype", "constructor"]);
const scalar = v => typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));
export const conditionOperators = new Set(["equals","equalsIgnoreCase","contains","containsIgnoreCase","isTrue","isFalse"]);

export function evaluateCondition(actual, op, expected) {
  switch (op) {
    case "equals": return actual === expected;
    case "equalsIgnoreCase": return typeof actual === "string" && typeof expected === "string" && actual.toLowerCase() === expected.toLowerCase();
    case "contains": return typeof actual === "string" && typeof expected === "string" && actual.includes(expected);
    case "containsIgnoreCase": return typeof actual === "string" && typeof expected === "string" && actual.toLowerCase().includes(expected.toLowerCase());
    case "isTrue": return actual === true;
    case "isFalse": return actual === false;
    default: return false;
  }
}

function validKey(key) {
  return typeof key === "string" && key.length <= 240 && safePath.test(key) && !key.split(".").some(part => safeParts.has(part));
}

const bindable = f => f.variable !== false && (f.type === "checkbox" || (f.type === "input-field" && f.format === "number"));
export function bindingAllowed(f, value) {
  return f.variable === false ? false : f.type === "input-field" && f.format === "text" ? scalar(value) :
    f.type === "checkbox" ? scalar(value) :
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

export function literal(f, value) {
  if (f.type === "checkbox") {
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
  } else if (f.type === "input-field" && f.format === "number") {
    if ((typeof value === "string" && value.trim() !== "") || typeof value === "number") {
      const n = Number(value);
      if (Number.isFinite(n)) return Math.max(f.min ?? -Infinity, Math.min(f.max ?? Infinity, f.step === 1 ? Math.round(n) : n));
    }
  } else if (f.type === "color") {
    if (typeof value === "string" && /^#[\da-f]{6}$/i.test(value)) return value.toLowerCase();
  } else if (f.options) {
    if (f.options.some(option => option.value === value)) return value;
  } else if (typeof value === "string") {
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
    if (f.type === "checkbox" && token.startsWith("[")) {
      let rule;
      try { rule = JSON.parse(token); } catch { continue; }
      if (!Array.isArray(rule)) continue;
      const [key, op, value] = rule;
      const unary = op === "isTrue" || op === "isFalse";
      if (validKey(key) && conditionOperators.has(op) && (unary || scalar(value))) {
        bindings[f.id] = { key, op, ...(unary ? {} : { value }) };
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
      const token = b.op ? JSON.stringify([b.key, b.op, b.value]) : "{" + b.key + "}" + (typeof b.equals === "boolean" ? "=" + b.equals : "");
      url.searchParams.set("bind." + f.id, token);
    }
  }
  return url;
}

export function getVariable(schema, packet, key) {
  const definitions = schema.events[packet?.type]?.variables;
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
      result[f.id] = b.op && f.type === "checkbox" && scalar(received)
        ? evaluateCondition(received, b.op, b.value)
        : bindingAllowed(f, received)
          ? literal(f, typeof b.equals === "boolean" ? received === b.equals : received)
          : value;
    } else if (f.type === "input-field" && f.format === "text") {
      result[f.id] = value.replace(/\{([A-Za-z0-9_.-]+)\}/g, (token, key) => {
        const received = getVariable(schema, packet, key);
        return scalar(received) ? String(received).slice(0, 160) : token;
      }).slice(0, 500);
    } else result[f.id] = value;
  }
  return result;
}

export function normalizePacket(obj, mode = "both") {
  if (!obj || typeof obj !== "object") return null;
  if (mode !== "action" && obj.event?.source === "Twitch" && obj.event?.type === "Follow" && obj.data && typeof obj.data === "object") {
    return { type: "Twitch.Follow", source: "Native", data: obj.data };
  }
  if (mode !== "native" && obj.type === "widgets.demo" && obj.args && typeof obj.args === "object" && !Array.isArray(obj.args)) {
    return { type: "widgets.demo", source: "Action", data: { args: obj.args } };
  }
  return null;
}

export const samples = {
  native: { type: "Twitch.Follow", source: "Sample · Native", data: { targetUser: { name: "Alex Rivera", login: "alexrivera" }, isTest: true } },
  action: { type: "widgets.demo", source: "Sample · Action", data: { args: { viewerName: "Morgan Lee", isTest: false, points: 250 } } }
};

export function connect({ port, source, onPacket, onStatus }, Socket = globalThis.WebSocket) {
  let socket, timer, stopped = false, retry = 1000;
  let generation = 0;
  function start() {
    const attempt = ++generation;
    onStatus("Connecting");
    try { socket = new Socket("ws://127.0.0.1:" + port + "/"); }
    catch { onStatus("Unavailable"); return; }
    const current = socket;
    current.addEventListener("open", () => {
      if (stopped || attempt !== generation) return;
      retry = 1000;
      onStatus("Connected");
      if (source !== "action") {
        current.send(JSON.stringify({ request: "Subscribe", id: "widgets-demo", events: { Twitch: ["Follow"] } }));
      }
    });
    current.addEventListener("message", evt => {
      if (stopped || attempt !== generation || typeof evt.data !== "string" || evt.data.length > 65536) return;
      let frame;
      try { frame = JSON.parse(evt.data); } catch { return; }
      if (frame?.id === "widgets-demo" && frame.status === "error") onStatus("Subscription rejected");
      const packet = normalizePacket(frame, source);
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
