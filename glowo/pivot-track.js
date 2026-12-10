const wrap = phase => phase - Math.floor(phase);

function softMin(a, b, span) {
  const overlap = Math.max(0, span - Math.abs(a - b)) / span;
  return Math.min(a, b) - overlap * overlap * span / 4;
}

export function createPivotTrack(width, height, geometry, reach) {
  // A shallow lobe needs a smaller track so its tip can still clear the
  // tangent point. Deep lobes follow the base glow's exact rounded contour.
  const scale = Math.min(1, reach / (geometry.center * 1.18));
  const center = geometry.center * scale, radius = geometry.radius * scale;
  const rootInset = center - radius;
  const easeSpan = Math.min(reach * 0.18, reach - center);
  const halfTop = width / 2 - center, halfSide = height / 2 - center;
  const arc = Math.PI * radius / 2, quarter = halfTop + arc + halfSide;

  function steer(value, extent) {
    return -softMin(-reach, -softMin(value, extent - reach, easeSpan), easeSpan);
  }

  return {
    perimeter:4 * quarter,
    frameAt(phase) {
      const turn = wrap(phase) * 4;
      const quadrant = Math.floor(turn), part = turn - quadrant;
      const distance = (quadrant % 2 ? 1 - part : part) * quarter;
      let rootX, rootY, tipX, tipY;
      if (distance <= halfTop) {
        rootX = width / 2 + distance;
        rootY = rootInset;
        tipX = steer(rootX, width);
        tipY = reach;
      } else if (distance < halfTop + arc) {
        const angle = (distance - halfTop) / radius;
        rootX = width - center + radius * Math.sin(angle);
        rootY = center - radius * Math.cos(angle);
        tipX = width - reach;
        tipY = reach;
      } else {
        rootX = width - rootInset;
        rootY = center + distance - halfTop - arc;
        tipX = width - reach;
        tipY = steer(rootY, height);
      }
      // The tip eases to a fixed point before the root enters the arc,
      // then eases out along the next side. Mirror the same turn everywhere.
      const left = quadrant >= 2, bottom = quadrant === 1 || quadrant === 2;
      return {
        rootX:left ? width - rootX : rootX,
        rootY:bottom ? height - rootY : rootY,
        tipX:left ? width - tipX : tipX,
        tipY:bottom ? height - tipY : tipY
      };
    }
  };
}
