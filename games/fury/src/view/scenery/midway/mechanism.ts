import { Container, Matrix, Sprite } from 'pixi.js';
import type { MidwayPiece, MidwaySheet } from './pages';

/** Pin a cutout in its original drawing coordinates, retaining the painted pivot. */
export function midwayJoint(
  parent: Container,
  art: MidwaySheet,
  name: MidwayPiece,
  x = 0,
  y = 0,
  px = 0,
  py = 0,
) {
  const part = new Sprite(art.frame(name));
  part.label = name;
  part.pivot.set(px, py);
  part.position.set(x, y);
  return parent.addChild(part);
}

/** A compound part owns its painted surface and any moving fittings in the same local frame. */
export function midwayMount(
  parent: Container,
  art: MidwaySheet,
  name: MidwayPiece,
  x: number,
  y: number,
  px: number,
  py: number,
) {
  const joint = parent.addChild(new Container({ label: name }));
  joint.position.set(x, y);
  joint.pivot.set(px, py);
  midwayJoint(joint, art, name).label = 'surface';
  return joint;
}

/** The local wheel turns in a circle. Its oblique projection remains fixed on the axle. */
export function midwayAxle(
  parent: Container,
  x: number,
  y: number,
  a: number,
  b: number,
  c: number,
  d: number,
) {
  const face = parent.addChild(new Container());
  face.setFromMatrix(new Matrix(a, b, c, d, x, y));
  return face.addChild(new Container({ label: 'axle' }));
}

/** A fixed-duration ballistic arc, zero outside its interval. */
export function midwayArc(t: number, duration: number) {
  if (t <= 0 || t >= duration) return 0;
  const u = t / duration;
  return 4 * u * (1 - u);
}

/** Place one straight link so that both ends meet their pegs even across a skipped frame. */
export function midwayLink(
  link: Sprite,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  link.position.set(x0, y0);
  link.rotation = Math.atan2(dy, dx);
  link.scale.x = Math.sqrt(dx * dx + dy * dy) / link.texture.width;
}
