import { createEffectList } from "../effects/effect-list.js";
import { canBindColor, createProfiles, flatten, literal, resolve, validKey } from "../runtime.js";

// Older glowo URLs had a single speed for both entrances.
function migrateSpeed(values, params, prefix, saved) {
  const speed = params.get(prefix + "entrance-speed") ?? saved?.values?.["entrance-speed"];
  if (speed != null) {
    const key = values.entrance === "wave" ? "entrance-wave-speed" : "entrance-fade-speed";
    values[key] ??= speed;
  }
}

export function createEventProfiles(schema) {
  const effectList = createEffectList(
    schema.eventProfiles.effectList,
    { flatten, literal, resolve, validKey, canBindColor },
    schema
  );
  return createProfiles(schema, { effectList, migrate: migrateSpeed, legacyKeys: ["entrance-speed"] });
}
