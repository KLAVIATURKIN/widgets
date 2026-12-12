export function entranceTiming(duration, speed = 1) {
  const release = Math.min(440, duration * 0.35);
  const attack = Math.min(Math.min(220, duration * 0.25) / speed, duration * 0.9 - release);
  return { attack, release };
}

// Opacity runs independently from the canvas, including after the last highlight.
export function entranceFrames(opacity, attack, duration) {
  return [
    { opacity, offset: 0, easing: "ease-out" },
    { opacity: 1, offset: attack / duration }
  ];
}

export function fadeOutFrames(release, duration) {
  return [
    { opacity: 1, offset: 1 - release / duration, easing: "ease-in" },
    { opacity: 0, offset: 1 }
  ];
}
