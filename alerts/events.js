import { createProfiles, getVariable } from "./assets/runtime.js";

export function createEventProfiles(schema) {
  const model = createProfiles(schema);

  // Only animate actual quantities. Numeric-looking strings, IDs, fallback text
  // and codes with leading zeroes must remain exactly as supplied.
  function counters(profile, packet) {
    const cells = new Set();
    for (let number = 1; number <= 4; number++) {
      const key = model.getBinding(profile, "value-" + number)?.key;
      if (!key || /id$/i.test(key)) {
        continue;
      }
      const value = getVariable(schema, packet, key);
      if (Number.isSafeInteger(value) && value >= 0) {
        cells.add(number);
      }
    }
    return cells;
  }

  return { ...model, counters };
}
