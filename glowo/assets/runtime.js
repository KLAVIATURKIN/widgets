// Streamer.bot can expose the shared runtime as either ".common" or "common".
const runtime = await import("../../.common/runtime/config.js")
  .catch(() => import("../../common/runtime/config.js"));

export const {
  canBindColor, connect, connectionFields, decode, flatten, literal, resolve, validKey
} = runtime;
