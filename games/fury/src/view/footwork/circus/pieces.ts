import { Container, Graphics, Sprite } from 'pixi.js';
import type { FuryArt } from '../../art';

/** Pin a full prop or one moving part of a painting using its original 288 px registration. */
export function circusPiece(
  art: FuryArt,
  stage: Container,
  cell: number,
  label: string,
  x = 144,
  y = 144,
  edge?: number[],
) {
  const pivot = stage.addChild(new Container({ label }));
  const plate = pivot.addChild(new Sprite(art.stuntProp('LLRRX', cell)));
  plate.position.set(-x, -y);
  if (edge) {
    const clip = pivot.addChild(new Graphics().poly(edge).fill(0xffffff));
    clip.position.set(-x, -y);
    plate.mask = clip;
  }
  return pivot;
}

/** A taut line between two moving points, one screen-space unit long at rest. */
export function rigLine(
  line: Graphics,
  x: number,
  y: number,
  tx: number,
  ty: number,
  size: number,
) {
  const dx = tx - x,
    dy = ty - y;
  line.position.set(x, y);
  line.scale.set(Math.hypot(dx, dy), size);
  line.rotation = Math.atan2(dy, dx);
}

/** Red scallops and pale tips leave the contact point readable even over an open tent. */
export function ringBurst() {
  const g = new Graphics({ label: 'ring burst' });
  for (let i = 0; i < 14; i++) {
    const a = i * 0.449;
    const x = Math.cos(a),
      y = Math.sin(a);
    const reach = 58 + 17 * (i % 4);
    g.poly([
      x * 29,
      y * 29,
      x * 50 - y * 7,
      y * 50 + x * 7,
      x * reach,
      y * reach,
      x * 50 + y * 7,
      y * 50 - x * 7,
    ])
      .fill(i % 2 ? 0xffb129 : 0xe11744)
      .circle(x * (reach + 6), y * (reach + 6), 2 + (i % 3))
      .fill(0xffedac);
  }
  return g;
}
