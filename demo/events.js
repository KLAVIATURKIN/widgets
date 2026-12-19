export function normalizePacket(obj, mode = "both") {
  if (!obj || typeof obj !== "object") return null;
  if (mode !== "action" && obj.event?.source === "Twitch" && obj.event?.type === "Follow" && obj.data && typeof obj.data === "object") {
    return { type: "Twitch.Follow", source: "Native", data: obj.data };
  }
  if (mode !== "native" && obj.type === "widgets.demo" && obj.args && typeof obj.args === "object" && !Array.isArray(obj.args)) {
    return { type: "widgets.demo", source: "Action", data: { args: obj.args } };
  }
  return null;
}

export const samples = {
  native: { type: "Twitch.Follow", source: "Sample · Native", data: { targetUser: { name: "Alex Rivera", login: "alexrivera" }, isTest: true } },
  action: {
    type: "widgets.demo",
    source: "Sample · Action",
    data: { args: { viewerName: "Morgan Lee", isTest: false, points: 250, createdAt: "2023-02-04T18:33:04Z" } }
  }
};

export const protocol = { id:"widgets-demo", subscriptions:{ Twitch:["Follow"] }, normalize:normalizePacket };
