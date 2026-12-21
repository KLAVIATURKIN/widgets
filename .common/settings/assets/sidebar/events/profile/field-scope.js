import { literal } from "../../../../../runtime/config.js";

// Keep DOM IDs unique without changing profile, nested effect or binding keys.
export function createFieldScope(profile) {
  const byId = new Map();
  const byKey = new Map();
  const scopeField = (field, keyFor = (key) => key, item) => {
    const localKey = keyFor(field.id);
    const key = field.sharedField ?? localKey;
    const scoped = {
      ...(field.sharedField && byKey.get(key)),
      ...field,
      id: "event-" + profile.id + "-" + localKey.replaceAll(".", "-"),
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
    if (!field.sharedField) {
      byKey.set(key, scoped);
    }
    return scoped;
  };
  const storedValue = (field) => (field.valueStore ?? profile.values)[field.sourceKey ?? field.valueKey];
  const getValue = (id) => {
    const field = byId.get(id);
    if (field.currentValue) {
      return field.currentValue();
    }
    const value = storedValue(field);
    if (value != null || !field.inherit) {
      return value;
    }
    const parentValue = profile.values[field.inherit];
    if (field.inheritProperty) {
      const options = byKey.get(field.inherit).options;
      return options.find(option => option.value === parentValue)?.[field.inheritProperty];
    }
    return parentValue;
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
