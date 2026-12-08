import { bindingAllowed, getVariable, literal, validKey } from "./config.js";

const PARAM = "eventProfiles";
const MAX_CUSTOM = 16;
const MAX_NAME = 64;
const CUSTOM_ID = /^custom-[1-9]\d{0,3}$/;
const colorField = { type:"color", variable:true };
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const normalized = name => name.trim().toLowerCase();
const validName = name => typeof name === "string" && name.length <= MAX_NAME &&
  name.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(name);

export function createEventProfiles(schema) {
  const { actionType, builtIn, fields, sampleArgs } = schema.eventProfiles;
  const byId = new Map(builtIn.map(profile => [profile.id, profile]));
  const byNative = new Map(builtIn.map(profile => [profile.native, profile.id]));
  const defaults = Object.fromEntries(fields.map(field => [field.id, field.default]));
  const fromValues = (template, values) => Object.fromEntries(fields.map(field => {
    const fallback = template?.[field.id] ?? defaults[field.id];
    return [field.id, literal({ ...field, default:fallback }, values?.[field.id])];
  }));
  const builtInValues = spec => ({ ...defaults, color:spec.color ?? defaults.color });

  function make(spec, { id, name, enabled, values, bindColor } = {}) {
    return {
      id:spec?.id ?? id,
      name:spec?.label ?? name,
      builtIn:Boolean(spec),
      enabled:typeof enabled === "boolean" ? enabled : true,
      values:fromValues(spec && builtInValues(spec), values),
      ...(validKey(bindColor) ? { bindColor } : {})
    };
  }
  function nameAvailable(name, profiles, except) {
    return Boolean(validName(name)) &&
      !profiles.some(profile => profile.id !== except && (normalized(profile.name) === normalized(name) ||
        (profile.builtIn && normalized(profile.id) === normalized(name))));
  }
  function read(params) {
    let saved = [];
    const raw = params.get(PARAM);
    if (raw && raw.length <= 16000) {
      try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) saved = parsed.filter(object); }
      catch { /* Invalid imported settings use the defaults. */ }
    }
    const profiles = builtIn.map(spec => make(spec, saved.find(entry => entry.id === spec.id)));
    for (const entry of saved) {
      if (profiles.length >= builtIn.length + MAX_CUSTOM) break;
      if (typeof entry.id !== "string" || !CUSTOM_ID.test(entry.id) || profiles.some(profile => profile.id === entry.id)) continue;
      if (!nameAvailable(entry.name, profiles)) continue;
      profiles.push(make(null, { ...entry, name:entry.name.trim() }));
    }
    return profiles;
  }
  function write(params, profiles) {
    const list = profiles.flatMap(profile => {
      const spec = byId.get(profile.id);
      const baseline = spec ? builtInValues(spec) : defaults;
      const values = Object.fromEntries(fields.filter(field => profile.values[field.id] !== baseline[field.id])
        .map(field => [field.id, profile.values[field.id]]));
      const entry = {
        id:profile.id,
        ...(!spec ? { name:profile.name } : {}),
        ...(!profile.enabled ? { enabled:false } : {}),
        ...(Object.keys(values).length ? { values } : {}),
        ...(profile.bindColor ? { bindColor:profile.bindColor } : {})
      };
      return !spec || Object.keys(entry).length > 1 ? [entry] : [];
    });
    if (list.length) params.set(PARAM, JSON.stringify(list));
    else params.delete(PARAM);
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
  function resolve(profile, packet) {
    const resolved = profile.bindColor ? getVariable(schema, packet, profile.bindColor) : undefined;
    return {
      ...profile.values,
      color:bindingAllowed(colorField, resolved) ? resolved.toLowerCase() : profile.values.color
    };
  }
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
        return { type:actionType, source:"Action", eventName:frame.eventName.trim(), data:{ args:frame.args } };
      }
      return null;
    }
  };
  function sample(profile) {
    return { type:actionType, source:"Sample · Action", eventName:profile.name, data:{ args:{ ...sampleArgs } } };
  }
  return { fields, read, write, add, match, resolve, sample, protocol, nameAvailable, maxCustom:MAX_CUSTOM, maxName:MAX_NAME };
}
