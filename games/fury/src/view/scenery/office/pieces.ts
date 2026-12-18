import { Sprite, type Container } from 'pixi.js';
import type { Atlas } from '../../../../../../packages/render/src/index';

/** Packed by scripts/art/office.mjs. The two short sides of a form share its center crease. */
export const MINISTRY_PARTS = [
  ['black', { x: 0, y: 0, w: 176, h: 216 }],
  ['red', { x: 176, y: 0, w: 80, h: 184 }],
  ['rose', { x: 256, y: 0, w: 96, h: 108 }],
  ['bronze', { x: 352, y: 0, w: 112, h: 120 }],
  ['gold', { x: 256, y: 112, w: 80, h: 80 }],
  ['speaker', { x: 336, y: 120, w: 64, h: 80 }],
  ['chair', { x: 400, y: 120, w: 100, h: 100 }],
  ['robes', { x: 0, y: 216, w: 88, h: 88 }],
  ['head', { x: 88, y: 216, w: 64, h: 64 }],
  ['jaw', { x: 152, y: 216, w: 64, h: 64 }],
  ['wig', { x: 216, y: 216, w: 72, h: 72 }],
  ['gavel', { x: 288, y: 216, w: 80, h: 80 }],
  ['web', { x: 368, y: 224, w: 48, h: 48 }],
  ['left leaf', { x: 0, y: 304, w: 32, h: 40 }],
  ['right leaf', { x: 32, y: 304, w: 32, h: 40 }],
  ['teeth', { x: 64, y: 304, w: 44, h: 32 }],
  ['ink', { x: 112, y: 304, w: 60, h: 28 }],
  ['coil', { x: 226, y: 304, w: 24, h: 16 }],
  ['socket', { x: 250, y: 304, w: 24, h: 24 }],
  ['bearing', { x: 274, y: 304, w: 48, h: 48 }],
] as const;

type Name = (typeof MINISTRY_PARTS)[number][0];

/** All moving parts, including the Ministry's miniature judge, use this page. */
export type MinistrySheet = Atlas<Name>;

/** Hinges and sockets use a pivot in the cut piece's own pixels. */
export function officeJoint(
  owner: Container,
  sheet: MinistrySheet,
  name: Name,
  x: number,
  y: number,
  px: number,
  py: number,
) {
  const part = new Sprite(sheet.frame(name));
  part.label = name;
  part.pivot.set(px, py);
  part.position.set(x, y);
  return owner.addChild(part);
}
