// Queue a single trigger while the iframe loads and restore the active help target on ready.
export function createPreviewController(frame) {
  let mode = "static";
  let ready = false;
  let pending = false;
  let currentTarget;

  function highlight(target, profileId) {
    currentTarget = { target, profileId };
    frame.post({ kind: "highlight", ...currentTarget });
  }

  function configure(query, packet, profileId, trigger = false) {
    if (!ready) {
      pending ||= trigger;
      return;
    }
    frame.post({
      kind: "configure",
      query,
      mode,
      trigger,
      packet,
      ...(profileId ? { profileId } : {})
    });
  }

  function load(widgetURL, onReady) {
    frame.load(widgetURL, () => {
      ready = true;
      onReady(pending);
      pending = false;
      highlight(currentTarget?.target, currentTarget?.profileId);
    });
  }

  function changeMode(next) {
    if (mode === next) {
      return false;
    }
    mode = next;
    pending = false;
    return true;
  }

  return {
    load,
    configure,
    highlight,
    changeMode,
    getMode: () => mode,
    cancelPending() {
      pending = false;
    }
  };
}
