// Fixed Twitch Cheer IDs identify the artwork. Editing the lower bounds
// changes which image wins, never the URLs that an event is allowed to load.
const tiers = [100, 1000, 5000, 10000, 100000];

export function cheerTier(amount, style) {
  const count = typeof amount === "string" && /^\d+$/.test(amount.trim()) ? Number(amount) : amount;
  if (!style["bits-cheermotes"] || !Number.isSafeInteger(count) || count < 1) {
    return;
  }
  let best = 1;
  let minimum = 1;
  for (const tier of tiers) {
    const start = style["bits-min-" + tier];
    if (start >= minimum && start <= count) {
      best = tier;
      minimum = start;
    }
  }
  return best;
}
