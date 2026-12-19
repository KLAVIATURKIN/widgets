import { formatDate } from "../runtime.js";

const icons = {
  raid: "M2 9L12 2l10 7v11h-7v-7H9v7H2z",
  sub: "M12 1l3 7 8 1-6 6 2 8-7-4-7 4 2-8-6-6 8-1z",
  follow: "M12 22L2 12C-5 3 7-2 12 5 17-2 29 3 22 12Z",
  gift: "M2 9h20v4H2zm2 5h7v8H4zm9 0h7v8h-7zM11 8C-1 8 5-4 12 5 19-4 25 8 13 8z",
  bits: "M12 1L2 15l10 8 10-8z"
};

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
  const icon = { resub: "sub", "gift-bomb": "gift" }[profile.id] ?? profile.id;
  return {
    name: anonymous ? "Anonymous" : display || login || profile.name,
    badge: profile.name,
    icon: icons[icon] ?? icons.sub,
    avatar: anonymous ? "" : image,
    url: anonymous ? "" : url,
    meta: anonymous ? "" : [date, id && "ID " + id].filter(Boolean).join("  ·  ")
  };
}
