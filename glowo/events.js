import { createEffectList } from "./effect-list.js";

const { canBindColor, flatten, literal, resolve, validKey } =
  await import("../.common/runtime/config.js").catch(() => import("../common/runtime/config.js"));

const PARAM = "eventProfiles";
const MAX_CUSTOM = 16;
const MAX_NAME = 64;
const CUSTOM_ID = /^custom-[1-9]\d{0,3}$/;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const normalized = name => name.trim().toLowerCase();
const validName = name => typeof name === "string" && name.length <= MAX_NAME &&
  name.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(name);

export function createEventProfiles(schema) {
  const { actionType, builtIn, fields, sampleArgs, effectList:effectSchema } = schema.eventProfiles;
  const effectList = createEffectList(effectSchema, { flatten, literal, resolve, validKey, canBindColor }, schema);
  const byId = new Map(builtIn.map(profile => [profile.id, profile]));
  const byNative = new Map(builtIn.map(profile => [profile.native, profile.id]));
  const valueFields = flatten([{ fields }]);
  const colorKeys = new Set(valueFields.filter(canBindColor).map(field => field.id));
  const defaults = Object.fromEntries(valueFields.map(field => [field.id, field.default]));
  const fromValues = (template, values) => Object.fromEntries(valueFields.map(field => {
    const fallback = template?.[field.id] ?? defaults[field.id];
    return [field.id, literal({ ...field, default:fallback }, values?.[field.id])];
  }));
  const builtInValues = spec => ({ ...defaults, color:spec.color ?? defaults.color });

  function make(spec, { id, name, enabled, values, bindings, effects = [] } = {}) {
    return {
      id:spec?.id ?? id,
      name:spec?.label ?? name,
      builtIn:Boolean(spec),
      enabled:typeof enabled === "boolean" ? enabled : true,
      values:fromValues(spec && builtInValues(spec), values),
      bindings:bindings ?? Object.create(null),
      effects
    };
  }
  function nameAvailable(name, profiles, except) {
    return Boolean(validName(name)) &&
      !profiles.some(profile => profile.id !== except && (normalized(profile.name) === normalized(name) ||
        (profile.builtIn && normalized(profile.id) === normalized(name))));
  }
  function legacyEntries(params) {
    const raw = params.get(PARAM);
    if (!raw || raw.length > 16000) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(object) : [];
    } catch { return []; }
  }

  function read(params) {
    const legacy = legacyEntries(params);
    const customIds = new Set(legacy.filter(entry => typeof entry.id === "string" && CUSTOM_ID.test(entry.id)).map(entry => entry.id));
    for (const key of params.keys()) {
      if (!key.endsWith(".name")) continue;
      const id = key.slice(0, -5);
      if (CUSTOM_ID.test(id)) customIds.add(id);
    }

    function readProfile(id) {
      const saved = legacy.find(entry => entry.id === id);
      const values = { ...saved?.values };
      for (const field of valueFields) {
        const value = params.get(id + "." + field.id);
        if (value !== null) values[field.id] = value;
      }
      const legacySpeed = params.get(id + ".entrance-speed") ?? saved?.values?.["entrance-speed"];
      if (legacySpeed != null) {
        const speedKey = values.entrance === "wave" ? "entrance-wave-speed" : "entrance-fade-speed";
        values[speedKey] ??= legacySpeed;
      }
      const enabled = params.get(id + ".enabled"), bindings = Object.create(null);
      for (const field of colorKeys) {
        const key = params.get("bind." + id + "." + field) ?? (field === "color" ? saved?.bindColor : undefined);
        if (validKey(key)) bindings[field] = { key };
      }
      return {
        id,
        name:params.get(id + ".name") ?? saved?.name,
        enabled:enabled === "false" ? false : enabled === "true" ? true : saved?.enabled,
        values, bindings, effects:effectList.read(params, id + ".")
      };
    }

    const profiles = builtIn.map(spec => make(spec, readProfile(spec.id)));
    for (const id of customIds) {
      if (profiles.length >= builtIn.length + MAX_CUSTOM) break;
      const entry = readProfile(id);
      if (nameAvailable(entry.name, profiles)) profiles.push(make(null, { ...entry, name:entry.name.trim() }));
    }
    return profiles;
  }

  function write(params, profiles) {
    const owned = key => {
      const effect = /^(?:bind\.)?([a-z0-9-]+)\.effect\.[1-9]\d*\.[a-z-]+$/.exec(key);
      if (effect) return byId.has(effect[1]) || CUSTOM_ID.test(effect[1]);
      const match = /^(bind\.)?([a-z0-9-]+)\.([a-z0-9-]+)$/.exec(key);
      if (!match) return false;
      const [, binding, id, prop] = match;
      if (!byId.has(id) && !CUSTOM_ID.test(id)) return false;
      return binding ? colorKeys.has(prop) : prop === "name" || prop === "enabled" || prop === "entrance-speed" || valueFields.some(field => field.id === prop);
    };
    for (const key of new Set(params.keys())) {
      if (key === PARAM || owned(key)) params.delete(key);
    }
    for (const profile of profiles) {
      const spec = byId.get(profile.id);
      const baseline = spec ? builtInValues(spec) : defaults;
      const prefix = profile.id + ".";
      if (!spec) params.set(prefix + "name", profile.name);
      if (!profile.enabled) params.set(prefix + "enabled", "false");
      for (const field of valueFields) {
        const value = profile.values[field.id];
        if (value !== baseline[field.id]) params.set(prefix + field.id, String(value));
      }
      effectList.write(params, prefix, profile.effects);
      for (const field of colorKeys) {
        const binding = profile.bindings[field];
        if (binding) params.set("bind." + prefix + field, binding.key);
      }
    }
  }

  function add(profiles) {
    if (profiles.length >= builtIn.length + MAX_CUSTOM) return null;
    let suffix = 1;
    while (profiles.some(profile => profile.id === "custom-" + suffix)) suffix++;
    let n = 1;
    while (!nameAvailable(n === 1 ? "Custom event" : "Custom event " + n, profiles)) n++;
    const profile = make(null, { id:"custom-" + suffix, name:n === 1 ? "Custom event" : "Custom event " + n });
    profiles.push(profile);
    return profile;
  }
  function match(profiles, packet) {
    if (packet?.profileId) return profiles.find(profile => profile.id === packet.profileId);
    if (!validName(packet?.eventName)) return undefined;
    const name = normalized(packet.eventName);
    return profiles.find(profile => normalized(profile.name) === name ||
      (profile.builtIn && normalized(profile.id) === name));
  }
  function resolveProfile(profile, packet) {
    const style = resolve(valueFields, schema, profile, packet);
    style.effects = effectList.resolve(profile.effects, packet);
    return style;
  }
  const actionPacket = (eventName, args, source) => ({
    type:actionType, source, eventName, data:{ type:actionType, eventName, args }
  });
  const protocol = {
    id:actionType,
    subscriptions:{ Twitch:[...byNative.keys()] },
    normalize(frame, source) {
      if (!object(frame)) return null;
      const native = frame.event?.type;
      if (source !== "action" && frame.event?.source === "Twitch" && byNative.has(native) && object(frame.data)) {
        return { type:"Twitch." + native, source:"Native", profileId:byNative.get(native), data:frame.data };
      }
      if (source !== "native" && frame.type === actionType && validName(frame.eventName) && object(frame.args)) {
        return actionPacket(frame.eventName.trim(), frame.args, "Action");
      }
      return null;
    }
  };
  function sample(profile) {
    return actionPacket(profile.name, { ...sampleArgs }, "Sample · Action");
  }
  function getBinding(profile, field) {
    return colorKeys.has(field) ? profile.bindings[field] : effectList.getBinding(profile, field);
  }
  function setBinding(profile, field, binding) {
    if (!colorKeys.has(field)) return effectList.setBinding(profile, field, binding);
    if (validKey(binding?.key)) profile.bindings[field] = { key:binding.key };
    else delete profile.bindings[field];
  }
  return { fields, effectList, read, write, add, match, resolve:resolveProfile, sample, protocol, nameAvailable, getBinding, setBinding,
    maxCustom:MAX_CUSTOM, maxName:MAX_NAME };
}
