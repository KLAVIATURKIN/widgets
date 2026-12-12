import { connect } from "../../../../runtime/config.js";

// Reuse the socket while unrelated card edits change the widget URL.
export function createConnection({ protocol, getValue, onPacket, onStatus }, open = connect) {
  let connectedKey, disconnect;

  function sync() {
    if (!protocol) {
      return;
    }
    const host = getValue("host");
    const port = getValue("port");
    const source = getValue("source");
    const key = host + "|" + port + "|" + source;
    if (key === connectedKey) {
      return;
    }
    connectedKey = key;
    disconnect?.();
    disconnect = open({ host, port, source, onPacket, onStatus, protocol });
  }

  function stop() {
    disconnect?.();
    disconnect = undefined;
    connectedKey = undefined;
  }

  return { sync, stop };
}
