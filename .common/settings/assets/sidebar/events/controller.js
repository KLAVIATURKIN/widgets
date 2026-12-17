// The inspector follows every packet; a disabled event must not replace the active preview.
export function createEventController({ model, samples, schema }, state, { inspect, sync, cancelPending }) {
  function initialProfile() {
    const profiles = state.getProfiles();
    if (schema?.previewTimeline && profiles) {
      return profiles.find(profile => profile.enabled) ?? profiles[0];
    }
    return profiles?.[0];
  }
  let selected = initialProfile()?.id;
  let displayed = model?.sample(state.profileFor(selected));
  let packet = displayed ?? samples?.native;

  function inspectPacket(next) {
    packet = next;
    inspect(next);
  }

  // Direct widget samples and live Streamer.bot events enter through the same path.
  function receive(next) {
    inspectPacket(next);
    if (model) {
      const profile = model.match(state.getProfiles(), next);
      if (!profile?.enabled) {
        return;
      }
      selected = profile.id;
      displayed = next;
    }
    sync(true);
  }

  function select(profile) {
    selected = profile?.id;
    displayed = model.sample(profile);
    inspectPacket(displayed);
  }

  function play(id) {
    const profile = state.profileFor(id);
    if (!profile?.enabled) {
      return;
    }
    select(profile);
    sync(true);
  }

  // Imports and deletion of the active profile discard stale triggers, not preview mode.
  function reset() {
    cancelPending();
    if (model) {
      select(initialProfile());
    }
  }

  function remove(profile) {
    state.removeProfile(profile);
    if (selected === profile.id) {
      reset();
    }
  }

  function rename(profile) {
    if (selected === profile.id) {
      select(profile);
    }
  }

  return {
    receive,
    play,
    focus(profile) {
      if (profile.enabled && profile.id !== selected) {
        select(profile);
        sync();
      }
    },
    reset,
    remove,
    rename,
    getPacket: () => packet,
    displayedPacket: () => (model ? displayed : packet),
    selectedId: () => selected
  };
}
