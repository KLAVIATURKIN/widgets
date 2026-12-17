// Queue a single trigger while the iframe loads and restore the active help target on ready.
export function createPreviewController(frame) {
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

  return {
    load,
    configure,
    highlight,
    cancelPending() {
      pending = false;
    }
  };
}
