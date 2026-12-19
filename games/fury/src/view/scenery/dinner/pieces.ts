import { Sprite, type Container, type Texture } from 'pixi.js';
import type { Atlas } from '../../../../../../packages/render/src/index';

/** The crown and the two jaws have distinct pivots, even when the king is suspended. */
export const ORBIT_PIECES = [
  ['saucer', { x: 0, y: 0, w: 160, h: 96 }],
  ['escort', { x: 162, y: 0, w: 96, h: 64 }],
  ['carriage', { x: 264, y: 0, w: 160, h: 160 }],
  ['spokes', { x: 0, y: 96, w: 32, h: 32 }],
  ['crown', { x: 36, y: 96, w: 52, h: 40 }],
  ['wave', { x: 92, y: 96, w: 44, h: 48 }],
  ['curl', { x: 140, y: 96, w: 48, h: 76 }],
  ['wrist', { x: 0, y: 144, w: 46, h: 46 }],
  ['left claw', { x: 48, y: 144, w: 62, h: 32 }],
  ['right claw', { x: 192, y: 96, w: 60, h: 32 }],
  ['cable', { x: 192, y: 136, w: 24, h: 26 }],
] as const;

/** The packed parts come from the originals at three quarters scale. Keep source pixel pivots. */
export const BANQUET_PIECES = [
  ['cloche', { x: 0, y: 0, w: 456, h: 294, logicalW: 608, logicalH: 392 }],
  ['roast', { x: 457, y: 0, w: 294, h: 159, logicalW: 392, logicalH: 212 }],
  [
    'near drumstick',
    { x: 457, y: 160, w: 135, h: 150, logicalW: 180, logicalH: 200 },
  ],
  [
    'far drumstick',
    { x: 593, y: 160, w: 84, h: 84, logicalW: 112, logicalH: 112 },
  ],
  ['head', { x: 593, y: 246, w: 144, h: 78, logicalW: 192, logicalH: 104 }],
  ['moustache', { x: 298, y: 295, w: 84, h: 42, logicalW: 112, logicalH: 56 }],
  ['whisker', { x: 383, y: 295, w: 54, h: 42, logicalW: 72, logicalH: 56 }],
  ['tray', { x: 0, y: 295, w: 297, h: 81, logicalW: 396, logicalH: 108 }],
  ['eye', { x: 683, y: 160, w: 42, h: 44 }],
  ['rope', { x: 752, y: 0, w: 6, h: 360, logicalW: 12, logicalH: 480 }],
  ['chain', { x: 759, y: 0, w: 9, h: 360, logicalW: 20, logicalH: 480 }],
] as const;

/** Only the selected world's sheet is resident. */
export type OrbitArt = Atlas<(typeof ORBIT_PIECES)[number][0]>;

/** Keep the sleeping bird, chains and lid in a single batch. */
export type BanquetArt = Atlas<(typeof BANQUET_PIECES)[number][0]>;

/** Pivot in pixels of the unscaled original. The frame name follows the moving part. */
export function dinnerJoint(
  owner: Container,
  texture: Texture,
  x: number,
  y: number,
  px: number,
  py: number,
) {
  const part = new Sprite(texture);
  part.label = texture.label ?? 'dinner prop';
  part.position.set(x, y);
  part.pivot.set(px, py);
  return owner.addChild(part);
}
