const QUARTER_TURN = Math.PI / 2;

export function createContourRibbon(width, height, geometry) {
  const halfWidth = width / 2, halfHeight = height / 2;
  const halfShort = Math.min(halfWidth, halfHeight);
  const referenceInset = geometry.center - geometry.radius;
  const referenceRatio = geometry.radius / (halfShort - referenceInset);
  const limit = 0.72;
  const rise = referenceInset * (limit / referenceRatio - 1);

  // The inset curves match the base contour at its reference depth. Each
  // curve keeps a rounded corner without collapsing into a nearest-edge seam.
  function radiusAt(inset) {
    return limit * inset / (inset + rise) * (halfShort - inset);
  }

  function locate(x, y, result) {
    const fx = Math.min(x, width - x), fy = Math.min(y, height - y);
    let inset = Math.min(fx, fy);
    let radius = radiusAt(inset);
    if (inset + radius > Math.max(fx, fy)) {
      // Invert the nested corner arcs only where a straight-edge inset is
      // outside its curve. The curves are nested, so the solution is unique.
      let low = 0, high = inset;
      for (let i = 0; i < 15; i++) {
        const mid = (low + high) / 2;
        const r = radiusAt(mid), center = mid + r;
        const dx = Math.max(0, center - fx), dy = Math.max(0, center - fy);
        if (dx * dx + dy * dy > r * r) high = mid;
        else low = mid;
      }
      inset = (low + high) / 2;
      radius = radiusAt(inset);
    }

    const center = inset + radius;
    const halfTop = halfWidth - center, halfSide = halfHeight - center;
    const arc = radius * QUARTER_TURN;
    const perimeter = 4 * (halfTop + halfSide + arc);
    let distance;
    if (fx < center && fy < center) {
      distance = halfTop + radius * Math.atan2(center - fx, center - fy);
    } else if (fx < fy) {
      distance = halfTop + arc + fy - center;
    } else {
      distance = halfWidth - fx;
    }
    const sign = (x < halfWidth) === (y < halfHeight) ? -1 : 1;
    const position = (y < halfHeight ? 0 : 0.5) + sign * distance / perimeter;
    result.inset = inset;
    result.position = perimeter > 0 ? position - Math.floor(position) : 0;
    return result;
  }

  return { radiusAt, locate };
}
