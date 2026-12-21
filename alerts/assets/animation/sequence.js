// Timeline boundaries are in milliseconds. Removing a card also removes its
// hold and transition. A standalone Event gets a longer reading interval.
export function createSequence(style, hasLink) {
  const event = style["show-event"] !== false;
  const details = style["show-details"] !== false;
  const profile = style["show-profile"] !== false && hasLink;
  const detailsStart = event && details ? 1060 : 0;
  const beforeProfile = details ? detailsStart + 3090 : event ? 2400 : 0;
  const profileStart = profile ? beforeProfile : Infinity;
  const exitStart = beforeProfile + (profile ? 8080 : 0);
  const duration = exitStart ? exitStart + 770 : 0;
  const initial = details ? detailsStart + 1740 : event ? 1200 : profile ? 2300 : 0;
  return { event, details, profile, detailsStart, profileStart, exitStart, duration, initial };
}
