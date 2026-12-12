// The inspector follows every packet; a disabled event must not replace the active preview.
export function createEventController({ model, samples }, state, { inspect, sync, cancelPending }) {
  let selected = state.getProfiles()?.[0]?.id;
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
      select(state.getProfiles()[0]);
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
    reset,
    remove,
    rename,
    getPacket: () => packet,
    displayedPacket: () => (model ? displayed : packet),
    selectedId: () => selected
  };
}
