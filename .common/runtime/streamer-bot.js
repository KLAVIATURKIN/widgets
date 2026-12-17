export const MAX_NAME = 64;
export const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
export const validName = name => typeof name === "string" && name.length <= MAX_NAME &&
  name.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(name);

export function createEventProtocol({ actionType, builtIn, sampleArgs }) {
  const byNative = new Map(builtIn.map(profile => [profile.native, profile.id]));
  const actionPacket = (eventName, args, source) => ({
    type:actionType, source, eventName, data:{ type:actionType, eventName, args }
  });
  const protocol = {
    id:actionType,
    subscriptions:{ Twitch:[...byNative.keys()] },
    normalize(frame, source) {
      if (!isObject(frame)) return null;
      const native = frame.event?.type;
      if (source !== "action" && frame.event?.source === "Twitch" && byNative.has(native) && isObject(frame.data)) {
        return { type:"Twitch." + native, source:"Native", profileId:byNative.get(native), data:frame.data };
      }
      if (source !== "native" && frame.type === actionType && validName(frame.eventName) && isObject(frame.args)) {
        return actionPacket(frame.eventName.trim(), frame.args, "Action");
      }
      return null;
    }
  };
  function sample(profile) {
    const spec = builtIn.find(event => event.id === profile.id);
    return actionPacket(profile.name, { ...sampleArgs, ...spec?.sampleArgs }, "Sample · Action");
  }

  return { protocol, sample };
}
