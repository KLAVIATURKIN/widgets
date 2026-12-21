import { decode, encode, literal } from "../../../runtime/config.js";

// Keep the browser-source URL independent of playback time, received events and open cards.
export function createSettingsState({ fields, widgetURL, model }, params) {
  let state;
  let profiles;

  function replace(next) {
    state = decode(fields, next);
    profiles = model?.read(next);
  }

  function toURL() {
    const url = encode(fields, state, widgetURL);
    model?.write(url.searchParams, profiles);
    return url;
  }

  function profileFor(id) {
    return profiles?.find((profile) => profile.id === id);
  }

  // Profile fields and ordinary fields share the picker but own different binding stores.
  function setBinding(field, binding) {
    const profile = profileFor(field.profileId);
    if (profile) {
      model.setBinding(profile, field.valueKey, binding);
      if (field.conditionGate && binding) {
        profile.values[field.valueKey] = true;
      }
    } else {
      state.bindings[field.id] = binding;
    }
  }

  replace(params);
  return {
    replace,
    toURL,
    profileFor,
    setBinding,
    getProfiles: () => profiles,
    getValue: (id) => state.values[id],
    getBinding: (id) => state.bindings[id],
    setValue(field, value) {
      state.values[field.id] = literal(field, value);
    },
    removeBinding(id) {
      delete state.bindings[id];
    },
    removeProfile(profile) {
      profiles = profiles.filter((entry) => entry !== profile);
    }
  };
}
