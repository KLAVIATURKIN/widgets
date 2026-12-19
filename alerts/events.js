import { createSequence } from "./assets/animation/sequence.js";
import { identity } from "./assets/events/identity.js";
import { createProfiles, formatDate, getVariable } from "./assets/runtime.js";

// Import the previous QR-only options once. New URLs keep them with the binding.
function migrateDate(values, params, prefix, saved, bindings) {
  const format = params.get(prefix + "profile-date-format")?.trim();
  const zone = params.get(prefix + "profile-time-zone")?.trim();
  const typed = values["profile-date"];
  if (typeof typed === "string" && typed.trim() && !params.has("bind." + prefix + "profile-date")) {
    // A typed QR label predating the createdAt default must stay fixed.
    values["profile-date"] = formatDate(typed, format || undefined, zone) || typed;
    delete bindings["profile-date"];
    return;
  }
  if (format?.length > 360 || zone?.length > 80 || /[{}|\u0000-\u001f]/.test((format ?? "") + (zone ?? ""))) {
    return;
  }
  const binding = bindings["profile-date"];
  if (binding && binding.dateFormat === undefined && (format || zone)) {
    binding.dateFormat = format || "MM.YYYY";
    if (zone) {
      binding.timeZone = zone;
    }
  }
}

export function createEventProfiles(schema) {
  const model = createProfiles(schema, {
    migrate: migrateDate,
    legacyKeys: ["profile-date-format", "profile-time-zone"]
  });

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
    return { style, user, sequence };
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
