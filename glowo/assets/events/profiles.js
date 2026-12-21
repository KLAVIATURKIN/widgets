import { createEffectList } from "../effects/effect-list.js";
import { canBindColor, createProfiles, flatten, literal, resolve, validKey } from "../runtime.js";

export function createEventProfiles(schema) {
  const effectList = createEffectList(
    schema.eventProfiles.effectList,
    { flatten, literal, resolve, validKey, canBindColor },
    schema
  );
  return createProfiles(schema, { effectList });
}
