// Support both the repository root and Streamer.bot's public "common" mapping.
export const { connect, connectionFields, decode, formatDate, getVariable } = await import("../../.common/runtime/config.js")
  .catch(() => import("../../common/runtime/config.js"));

export const { createProfiles } = await import("../../.common/runtime/profiles.js")
  .catch(() => import("../../common/runtime/profiles.js"));

export const { listenToEditor } = await import("../../.common/runtime/preview.js")
  .catch(() => import("../../common/runtime/preview.js"));
