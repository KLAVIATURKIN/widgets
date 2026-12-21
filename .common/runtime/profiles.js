import {
  canBindChoice, canBindColor, decodeCondition, decodeTextBinding, encodeCondition, encodeTextBinding,
  flatten, literal, resolve, validKey
} from "./config.js";
import { createEventProtocol, MAX_NAME, validName } from "./streamer-bot.js";

const MAX_CUSTOM = 16;
const CUSTOM_ID = /^custom-[1-9]\d{0,3}$/;
const normalized = name => name.trim().toLowerCase();

function supportsBinding(field) {
  return (field.type === "checkbox" && field.variable === true) ||
    canBindColor(field) || canBindChoice(field) || field.bindValue ||
    (field.type === "input-field" && field.format === "number" && field.variable === true);
}

function fieldSet(fields) {
  // An alias creates a second control, never a second URL value or binding.
  const valueFields = flatten([{ fields }]).filter(field => !field.sharedField);
  const bindingKeys = new Set(valueFields.filter(supportsBinding).map(field => field.id));
  const textFields = new Set(valueFields.filter(field => field.bindValue).map(field => field.id));
  const conditions = new Set(valueFields.filter(field =>
    field.type === "checkbox" && supportsBinding(field)
  ).map(field => field.id));
  const ownedKeys = new Set(["name", "enabled", ...valueFields.map(field => field.id)]);
  const defaults = Object.fromEntries(valueFields.map(field => [field.id, field.default]));
  return { fields, valueFields, bindingKeys, textFields, conditions, ownedKeys, defaults };
}

// Both the editor and the overlay read the same event defaults, bindings and URL.
export function createProfiles(schema, { effectList } = {}) {
  const { builtIn, fields, previewTarget } = schema.eventProfiles;
  const { protocol, sample } = createEventProtocol(schema.eventProfiles);
  const byId = new Map(builtIn.map(profile => [profile.id, profile]));
  // Compile shared cards once. Only events with extra cards need a separate layout.
  const shared = fieldSet(fields);
  const extended = new Map(builtIn.filter(spec => spec.fields).map(spec =>
    [spec.id, fieldSet([...fields, ...spec.fields])]
  ));
  const forEvent = id => extended.get(id) ?? shared;

  function initialValues(spec) {
    return { ...forEvent(spec?.id).defaults, ...spec?.defaults, ...(spec?.color && { color: spec.color }) };
  }

  function initialBindings(spec) {
    return { ...schema.eventProfiles.bindings, ...spec?.bindings };
  }

  function nameAvailable(name, profiles, except) {
    if (!validName(name)) {
      return false;
    }
    const key = normalized(name);
    return !profiles.some(profile => profile.id !== except &&
      (normalized(profile.name) === key || (profile.builtIn && normalized(profile.id) === key)));
  }

  function readProfile(id, params) {
    const spec = byId.get(id);
    const prefix = id + ".";
    const { valueFields, bindingKeys, conditions, textFields } = forEvent(id);
    const values = initialValues(spec);
    for (const field of valueFields) {
      const raw = params.get(prefix + field.id);
      if (raw !== null) {
        values[field.id] = literal({ ...field, default: values[field.id] }, raw);
      }
    }

    const bindings = Object.create(null);
    const fallback = initialBindings(spec);
    for (const field of bindingKeys) {
      const key = params.get("bind." + prefix + field) ?? fallback[field];
      if (conditions.has(field)) {
        const condition = decodeCondition(key);
        if (condition) {
          bindings[field] = condition;
        }
      } else if (textFields.has(field)) {
        const binding = decodeTextBinding(key);
        if (binding) {
          bindings[field] = binding;
        }
      } else if (validKey(key)) {
        bindings[field] = { key };
      }
    }

    return {
      id,
      name: spec?.label ?? params.get(prefix + "name"),
      builtIn: Boolean(spec),
      enabled: literal({ type: "checkbox", default: spec?.enabled ?? true }, params.get(prefix + "enabled")),
      values,
      bindings,
      effects: effectList?.read(params, prefix) ?? []
    };
  }

  function read(params) {
    const profiles = builtIn.map(({ id }) => readProfile(id, params));
    const customIds = new Set();
    for (const key of params.keys()) {
      if (key.endsWith(".name") && CUSTOM_ID.test(key.slice(0, -5))) {
        customIds.add(key.slice(0, -5));
      }
    }
    for (const id of customIds) {
      if (profiles.length >= builtIn.length + MAX_CUSTOM) {
        break;
      }
      const entry = readProfile(id, params);
      if (nameAvailable(entry.name, profiles)) {
        entry.name = entry.name.trim();
        profiles.push(entry);
      }
    }
    return profiles;
  }

  function owned(key) {
    const effect = /^(?:bind\.)?([a-z0-9-]+)\.effect\.[1-9]\d*\.[a-z-]+$/.exec(key);
    if (effect && effectList) {
      return byId.has(effect[1]) || CUSTOM_ID.test(effect[1]);
    }
    const match = /^(bind\.)?([a-z0-9-]+)\.([a-z0-9-]+)$/.exec(key);
    if (!match) {
      return false;
    }
    const [, binding, id, prop] = match;
    const { bindingKeys, ownedKeys } = forEvent(id);
    return (byId.has(id) || CUSTOM_ID.test(id)) && (binding ? bindingKeys : ownedKeys).has(prop);
  }

  function write(params, profiles) {
    for (const key of new Set(params.keys())) {
      if (owned(key)) {
        params.delete(key);
      }
    }
    for (const profile of profiles) {
      const spec = byId.get(profile.id);
      const { valueFields, bindingKeys } = forEvent(profile.id);
      const baseline = initialValues(spec);
      const prefix = profile.id + ".";
      if (!spec) {
        params.set(prefix + "name", profile.name);
      }
      if (profile.enabled !== (spec?.enabled ?? true)) {
        params.set(prefix + "enabled", String(profile.enabled));
      }
      for (const field of valueFields) {
        const value = profile.values[field.id];
        if (value !== baseline[field.id]) {
          params.set(prefix + field.id, value === null && field.auto != null ? "auto" : String(value));
        }
      }
      effectList?.write(params, prefix, profile.effects);
      const fallback = initialBindings(spec);
      for (const field of bindingKeys) {
        const binding = profile.bindings[field];
        const key = binding?.op ? encodeCondition(binding) : binding && encodeTextBinding(binding);
        if (key !== (fallback[field] ?? undefined)) {
          // Explicitly clearing a default binding must survive copying the URL.
          params.set("bind." + prefix + field, key ?? "");
        }
      }
    }
  }

  function add(profiles) {
    if (profiles.length >= builtIn.length + MAX_CUSTOM) {
      return null;
    }
    let suffix = 1;
    while (profiles.some(profile => profile.id === "custom-" + suffix)) {
      suffix++;
    }
    let name = "Custom event";
    for (let n = 2; !nameAvailable(name, profiles); n++) {
      name = "Custom event " + n;
    }
    const id = "custom-" + suffix;
    const profile = readProfile(id, new URLSearchParams({ [id + ".name"]: name }));
    profiles.push(profile);
    return profile;
  }

  function match(profiles, packet) {
    if (packet?.profileId) {
      return profiles.find(profile => profile.id === packet.profileId);
    }
    if (!validName(packet?.eventName)) {
      return undefined;
    }
    const name = normalized(packet.eventName);
    return profiles.find(profile => normalized(profile.name) === name ||
      (profile.builtIn && normalized(profile.id) === name));
  }

  function resolveProfile(profile, packet) {
    const style = resolve(forEvent(profile.id).valueFields, schema, profile, packet);
    if (effectList) {
      style.effects = effectList.resolve(profile.effects, packet);
    }
    return style;
  }

  function getBinding(profile, field) {
    return forEvent(profile.id).bindingKeys.has(field) ? profile.bindings[field] : effectList?.getBinding(profile, field);
  }

  function setBinding(profile, field, binding) {
    const { bindingKeys, conditions, textFields } = forEvent(profile.id);
    if (!bindingKeys.has(field)) {
      return effectList?.setBinding(profile, field, binding);
    }
    if (conditions.has(field) && binding) {
      const rule = decodeCondition(encodeCondition(binding));
      if (rule) {
        profile.bindings[field] = rule;
      }
    } else if (textFields.has(field) && binding) {
      const text = decodeTextBinding(encodeTextBinding(binding));
      if (text && text.key === binding.key) {
        profile.bindings[field] = text;
      }
    } else if (validKey(binding?.key)) {
      profile.bindings[field] = { key: binding.key };
    } else {
      delete profile.bindings[field];
    }
  }

  return {
    fields, fieldsFor: id => forEvent(id).fields, previewTarget, effectList, read, write, add, match, resolve: resolveProfile,
    sample, protocol, nameAvailable, getBinding, setBinding, maxCustom: MAX_CUSTOM, maxName: MAX_NAME
  };
}
