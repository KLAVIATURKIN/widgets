import { cheerTier } from "./cheer.js";
import { formatDate } from "../runtime.js";

function firstText(...values) {
  for (const value of values) {
    if (typeof value === "number" || (typeof value === "string" && value.trim())) {
      return String(value).trim().slice(0, 100);
    }
  }
  return "";
}

function webURL(value, image = false) {
  if (typeof value !== "string" || value.length > 360 || !/^https?:\/\//i.test(value.trim())) {
    return "";
  }
  try {
    const url = new URL(value);
    if (!url.username && !url.password && (!image || url.protocol === "https:")) {
      return value.trim();
    }
  } catch {
    // Invalid event data must never break the rest of the alert.
  }
  return "";
}

// Native Twitch actions name their actor differently. Never use a broadcaster's
// identity, a recipient or the event timestamp as a substitute for missing data.
export function identity(profile, packet, style = profile.values ?? {}) {
  const data = packet.type === "widgets.alerts" ? packet.data.args : packet.data;
  const person = data.raider ?? data.targetUser ?? data.user ?? {};
  const anonymous = data.isAnonymous === true || data.anonymous === true;
  const display = firstText(style.nickname, person.name, person.displayName, data.displayName, data.user, data.userName);
  const channel = firstText(person.login, data.login, data.userLogin, data.userName);
  const login = !anonymous && /^[a-z0-9_]{1,25}$/i.test(channel) ? channel.toLowerCase() : "";
  const id = firstText(style["profile-id"], person.id, data.userId);
  // Text bindings are already formatted. Only the automatic native fallback needs formatting here.
  const binding = profile.bindings?.["profile-date"];
  const created = person.createdAt || data.accountCreatedAt || data.userCreatedAt;
  const date = firstText(style["profile-date"]) || formatDate(created, binding?.dateFormat, binding?.timeZone);
  const image = webURL(style["avatar-url"], true) ||
    webURL(person.profileImageUrl ?? data.profileImageUrl ?? data.avatarUrl, true);
  const link = style["profile-url"]?.trim();
  const url = link ? webURL(link) : login && "https://twitch.tv/" + login;
  return {
    name: anonymous ? "Anonymous" : display || login || profile.name,
    badge: profile.name,
    cheer: profile.id === "bits" ? cheerTier(data.bits, style) : undefined,
    avatar: anonymous ? "" : image,
    url: anonymous ? "" : url,
    meta: anonymous ? "" : [date, id && "ID " + id].filter(Boolean).join("  ·  ")
  };
}
