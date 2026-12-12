import { literal } from "../../../../../runtime/config.js";

// Keep DOM IDs unique without changing profile, nested effect or binding keys.
export function createFieldScope(profile) {
  const byId = new Map();
  const scopeField = (field, keyFor = (key) => key, item) => {
    const key = keyFor(field.id);
    const scoped = {
      ...field,
      id: "event-" + profile.id + "-" + key.replaceAll(".", "-"),
      valueKey: key,
      profileId: profile.id,
      ...(item && { valueStore: item.values, sourceKey: field.id }),
      ...(field.children && {
        children: {
          ...field.children,
          fields: field.children.fields.map((child) => scopeField(child, keyFor, item))
        }
      })
    };
    byId.set(scoped.id, scoped);
    return scoped;
  };
  const storedValue = (field) => (field.valueStore ?? profile.values)[field.sourceKey ?? field.valueKey];
  const getValue = (id) => {
    const field = byId.get(id);
    if (field.currentValue) {
      return field.currentValue();
    }
    return storedValue(field) ?? (field.inherit ? profile.values[field.inherit] : undefined);
  };

  function setValue(field, value) {
    const store = field.valueStore ?? profile.values;
    store[field.sourceKey ?? field.valueKey] = literal(field, value);
  }

  return {
    scopeField,
    getValue,
    setValue,
    keyFor: (id) => byId.get(id).valueKey,
    isInherited: (field) => storedValue(field) == null
  };
}
