import assert from 'node:assert/strict';
const width = 600;
const height = 500;
const q = (x) => Math.round(4 * x);
const px = (x) => Math.max(0, Math.min(255, Math.round(255 * x)));

function spriteBasis(node) {
  const m = node.getGlobalTransform();
  const { orig } = node.texture;
  const a = node.anchor;
  const dx = orig.width * (0.5 - a.x),
    dy = orig.height * (0.5 - a.y);
  return {
    x: m.tx + m.a * dx + m.c * dy,
    y: m.ty + m.b * dx + m.d * dy,
    ax: orig.width * m.a,
    ay: orig.width * m.b,
    bx: orig.height * m.c,
    by: orig.height * m.d,
  };
}

function bounds(node) {
  const { positions, uvs } = node.geometry;
  assert.equal(positions.length, uvs.length, node.label);
  const m = node.getGlobalTransform();
  const points = [];
  let u0 = 1,
    u1 = 0,
    v0 = 1,
    v1 = 0;
  for (let i = 0; i < positions.length; i += 2) {
    const u = uvs[i],
      v = uvs[i + 1];
    const x = positions[i],
      y = positions[i + 1];
    points.push([u, v, m.tx + m.a * x + m.c * y, m.ty + m.b * x + m.d * y]);
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  return { u0, u1, v0, v1, points };
}

// Fit the actual projected vertices, retaining the cropped UV region of each hinged panel.
function fit(points, u0, u1, v0, v1) {
  let u = 0,
    v = 0,
    x = 0,
    y = 0;
  const n = points.length;
  for (const row of points) {
    u += row[0];
    v += row[1];
    x += row[2];
    y += row[3];
  }
  u /= n;
  v /= n;
  x /= n;
  y /= n;
  let uu = 0,
    uv = 0,
    vv = 0,
    ux = 0,
    uy = 0,
    vx = 0,
    vy = 0;
  for (const row of points) {
    const a = row[0] - u,
      b = row[1] - v,
      c = row[2] - x,
      d = row[3] - y;
    uu += a * a;
    uv += a * b;
    vv += b * b;
    ux += a * c;
    uy += a * d;
    vx += b * c;
    vy += b * d;
  }
  const det = uu * vv - uv * uv;
  if (Math.abs(det) < 1e-9) return;
  const ax = (ux * vv - vx * uv) / det,
    ay = (uy * vv - vy * uv) / det;
  const bx = (vx * uu - ux * uv) / det,
    by = (vy * uu - uy * uv) / det;
  const du = (u0 + u1) / 2 - u,
    dv = (v0 + v1) / 2 - v;
  return {
    x: x + du * ax + dv * bx,
    y: y + du * ay + dv * by,
    ax: ax * (u1 - u0),
    ay: ay * (u1 - u0),
    bx: bx * (v1 - v0),
    by: by * (v1 - v0),
    clip: [u0, v0, u1, v1],
  };
}

function project(node) {
  if (node.renderPipeId === 'sprite') return spriteBasis(node);
  if (!node.geometry?.positions) return;
  const { points, u0, u1, v0, v1 } = bounds(node);
  return fit(points, u0, u1, v0, v1);
}
function part(node, textures, labels) {
  const shape = project(node);
  if (!shape) return;
  const { x, y, ax, ay, bx, by, clip } = shape;
  const w = Math.hypot(ax, ay),
    h = Math.hypot(bx, by);
  if (!inFrame(x, y, w, h)) return;
  const mirrored = ax * by - bx * ay < 0;
  const direction = mirrored ? -1 : 1;
  const angle = (Math.atan2(ay * direction, ax * direction) * 180) / Math.PI;
  const name = textures.get(node.texture);
  assert.ok(
    name,
    'unmapped ' +
      node.label +
      ' ' +
      node.renderPipeId +
      ' ' +
      node.texture.label,
  );
  const key = (mirrored ? '~' : '') + name;
  let id = labels.indexOf(key);
  if (id < 0) {
    id = labels.length;
    labels.push(key);
  }
  const item = [
    id + 1,
    q(x),
    q(y),
    q(w),
    q(h),
    q(angle),
    node.getGlobalTint(),
    px(node.getGlobalAlpha()),
  ];
  if (!crop(item, clip, mirrored)) return;
  assert.ok(item.every(Number.isFinite), node.label);
  return item;
}

/** Sample the visible native display list with crop, facing and mesh observations. */
export function draw(root, ids, labels, observed) {
  const parts = [];
  function traverse(child) {
    if (!child.visible || !child.renderable || child.alpha <= 0.005) return;
    if (ids.has(child.texture))
      record(child, part(child, ids, labels), parts, observed);
    for (const next of child.children ?? []) traverse(next);
  }
  traverse(root);
  return parts;
}

function inFrame(x, y, w, h) {
  if (w < 0.8 || h < 0.8) return false;
  if (
    x + Math.max(w, h) < 0 ||
    y + Math.max(w, h) < 0 ||
    x - Math.max(w, h) > width ||
    y - Math.max(w, h) > height
  )
    return false;
  return true;
}
function crop(item, clip, mirrored) {
  if (clip) {
    const [u0, v0, u1, v1] = clip.map(px);
    if (u0 === u1 || v0 === v1) return false;
    if (u0 > 0 || u1 < 255 || v0 > 0 || v1 < 255)
      item.push(mirrored ? 255 - u1 : u0, v0, u1 - u0, v1 - v0);
  }
  return true;
}
function record(child, item, parts, observed) {
  if (!item) return;
  parts.push(item);
  if (item.length > 8) observed.crops++;
  if (child.geometry) observed.meshes++;
  observed.nodes++;
}
