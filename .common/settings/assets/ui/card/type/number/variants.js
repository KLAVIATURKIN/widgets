// Variants describe presentation only. The widget owns ranges, steps and units.
const byUnit = new Map([
  ["s", "duration"],
  ["%", "percent"], // Brightness, depth, width and opacity.
  ["×", "multiplier"],
  ["laps/s", "speed"],
  ["px", "size"]
]);

export function numberVariant(field) {
  const name = field.id === "port" ? "port" : (byUnit.get(field.unit) ?? "number");
  return {
    name,
    scrub: name === "size" || Boolean(field.slider),
    commitOnly: name === "port"
  };
}
