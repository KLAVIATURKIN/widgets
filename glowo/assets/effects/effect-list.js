export function createEffectList({ parentField, maxItems, selector, variants }, { flatten, literal, resolve, validKey, canBindColor }, schema) {
  const fields = type => flatten([{ fields:variants[type] ?? [] }]);
  const getField = (item, key) => fields(item.type).find(field => field.id === key);
  const make = (type, values = {}, bindings = Object.create(null)) => ({
    type,
    values:Object.fromEntries(fields(type).map(field => [field.id, literal(field, values[field.id])])),
    bindings
  });
  const keyFor = (index, key) => "effect." + (index + 1) + "." + key;
  function lookup(profile, key) {
    const match = /^effect\.([1-9]\d*)\.([a-z-]+)$/.exec(key ?? "");
    const item = match && profile.effects[Number(match[1]) - 1];
    return item && { item, field:getField(item, match[2]), key:match[2] };
  }
  function read(params, prefix) {
    const items = [];
    for (let index = 0; index < maxItems; index++) {
      const key = prefix + keyFor(index, "");
      const storedType = params.get(key + selector.id);
      const type = storedType === "ripple" ? "wave" : storedType;
      if (!selector.options.some(option => option.value === type)) continue;
      const values = {}, bindings = Object.create(null);
      for (const field of fields(type)) {
        const legacyColor = type === "drift" && field.id === "highlight-color" &&
          params.get(key + "custom-color") === "true";
        values[field.id] = params.get(key + field.id) ?? (legacyColor ? params.get(key + "color") ?? "#ffffff" : null);
        const binding = params.get("bind." + key + field.id) ??
          (legacyColor ? params.get("bind." + key + "color") : null);
        if (canBindColor(field) && validKey(binding)) bindings[field.id] = { key:binding };
      }
      items.push(make(type, values, bindings));
    }
    return items;
  }
  function write(params, prefix, items) {
    items.forEach((item, index) => {
      const key = prefix + keyFor(index, "");
      params.set(key + selector.id, item.type);
      for (const field of fields(item.type)) {
        if (item.values[field.id] !== field.default) params.set(key + field.id, String(item.values[field.id]));
        const binding = item.bindings[field.id];
        if (binding) params.set("bind." + key + field.id, binding.key);
      }
    });
  }
  function getBinding(profile, compoundKey) {
    const entry = lookup(profile, compoundKey);
    return entry?.item.bindings[entry.key];
  }
  function setBinding(profile, compoundKey, binding) {
    const entry = lookup(profile, compoundKey);
    if (!entry?.field || !canBindColor(entry.field)) return;
    if (validKey(binding?.key)) entry.item.bindings[entry.key] = { key:binding.key };
    else delete entry.item.bindings[entry.key];
  }
  return {
    parentField, maxItems, selector, variants, keyFor, read, write, getBinding, setBinding,
    add(items) {
      if (items.length >= maxItems) return false;
      items.push(make(selector.default));
      return true;
    },
    changeType(items, index, type) {
      const current = items[index];
      if (!current || !selector.options.some(option => option.value === type) || current.type === type) return;
      const newFields = fields(type);
      const bindings = Object.assign(Object.create(null), Object.fromEntries(
        Object.entries(current.bindings).filter(([id]) => newFields.some(field => field.id === id && canBindColor(field)))
      ));
      items[index] = make(type, current.values, bindings);
    },
    resolve(items, packet) {
      return items.map(item => ({ ...resolve(fields(item.type), schema, item, packet), type:item.type }));
    }
  };
}
