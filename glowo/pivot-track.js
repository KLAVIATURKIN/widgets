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

const QUARTER_SAMPLES = 1024;

export function createPivotField(width, height, geometry, reach) {
  const track = createPivotTrack(width, height, geometry, reach);
  const x = new Float64Array(QUARTER_SAMPLES + 1), y = new Float64Array(QUARTER_SAMPLES + 1);
  const dx = new Float64Array(QUARTER_SAMPLES + 1), dy = new Float64Array(QUARTER_SAMPLES + 1);
  for (let i = 0; i <= QUARTER_SAMPLES; i++) {
    const { rootX, rootY, tipX, tipY } = track.frameAt(i / (QUARTER_SAMPLES * 4));
    x[i] = rootX;
    y[i] = rootY;
    dx[i] = tipX - rootX;
    dy[i] = tipY - rootY;
  }

  return (px, py, sample) => {
    const east = px >= width / 2, south = py >= height / 2;
    const fx = east ? px : width - px;
    const fy = south ? height - py : py;

    // Fold to one quarter, then find the cross-section through this pixel.
    // Neighbors on the strip each follow their own root and inner tip, rather
    // than inheriting the orientation of its center.
    if (width - fx >= reach && fy >= reach) {
      sample.depth = 1;
      return;
    }
    const side = i => dx[i] * (fy - y[i]) - dy[i] * (fx - x[i]);
    let low = 0, high = QUARTER_SAMPLES;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (side(mid) < 0) low = mid;
      else high = mid;
    }
    const start = side(low), end = side(high);
    const mix = end === start ? 0 : Math.min(1, Math.max(0, -start / (end - start)));
    const rootX = x[low] + (x[high] - x[low]) * mix, rootY = y[low] + (y[high] - y[low]) * mix;
    const vx = dx[low] + (dx[high] - dx[low]) * mix, vy = dy[low] + (dy[high] - dy[low]) * mix;
    const quarter = (low + mix) / (QUARTER_SAMPLES * 4);
    sample.phase = south ? (east ? 0.5 - quarter : 0.5 + quarter) : (east ? quarter : 1 - quarter);
    sample.depth = Math.max(0, ((fx - rootX) * vx + (fy - rootY) * vy) / (vx * vx + vy * vy));
  };
}
