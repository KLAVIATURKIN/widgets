import { createSequence } from "./assets/animation/sequence.js";
import { identity } from "./assets/events/identity.js";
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

  function resolveAlert(profile, packet) {
    const style = model.resolve(profile, packet);
    const user = identity(profile, packet, style);
    const sequence = createSequence(style, Boolean(user.url));
    return {
      profileId: profile.id, style, user, sequence,
      counters: sequence.details ? counters(profile, packet) : null
    };
  }

  function previewTiming(profile, packet) {
    if (!profile?.enabled || !packet) {
      return { duration: 0, initial: 0 };
    }
    const { duration, initial } = resolveAlert(profile, packet).sequence;
    return { duration, initial, resetOnDurationChange: true };
  }

  return { ...model, counters, resolveAlert, previewTiming };
}
