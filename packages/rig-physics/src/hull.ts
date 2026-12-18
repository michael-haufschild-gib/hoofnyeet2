/**
 * Hull outlines: the convex hull Rapier will build from a hull
 * attachment's points, and its centre of area, where the body is centred so
 * its position is its centre of mass.
 */

/**
 * One chain of the monotone-chain hull over `sorted` points: each point
 * drops the last corners until the path turns clockwise on screen (y down)
 * into it, so collinear points drop too.
 */
function chain(
  sorted: readonly (readonly [number, number])[],
): [number, number][] {
  const out: [number, number][] = [];
  for (const [px, py] of sorted) {
    while (out.length >= 2) {
      const [ox, oy] = out[out.length - 2] ?? [0, 0];
      const [qx, qy] = out[out.length - 1] ?? [0, 0];
      if ((qx - ox) * (py - oy) > (qy - oy) * (px - ox)) break;
      out.pop();
    }
    out.push([px, py]);
  }
  out.pop();
  return out;
}

/** The convex hull of flat x, y pairs, its corners in turn (Andrew's monotone chain). */
function convexHull(points: readonly number[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < points.length; i += 2)
    pairs.push([points[i] ?? 0, points[i + 1] ?? 0]);
  pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return [...chain(pairs), ...chain([...pairs].reverse())];
}

/**
 * The centre of area of the convex hull of flat x, y pairs; the mean of the
 * corners when the hull has no area.
 */
export function hullCentroid(points: readonly number[]): [number, number] {
  const corners = convexHull(points);
  let area = 0;
  let x = 0;
  let y = 0;
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length] ?? p;
    const w = p[0] * q[1] - q[0] * p[1];
    area += w;
    x += (p[0] + q[0]) * w;
    y += (p[1] + q[1]) * w;
  });
  if (area !== 0) return [x / (3 * area), y / (3 * area)];
  const n = Math.max(1, corners.length);
  return [
    corners.reduce((sum, p) => sum + p[0], 0) / n,
    corners.reduce((sum, p) => sum + p[1], 0) / n,
  ];
}
