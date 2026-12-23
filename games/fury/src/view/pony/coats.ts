import type { Texture } from 'pixi.js';
import type {
  GpuScope,
  RenderHost,
} from '../../../../../packages/render/src/index';
import { bake } from '../../../../../packages/rig-pixi/src/index';
import {
  PONY_COATS,
  PONY_FACES,
  type PonyFace,
  type PonyCoat,
} from '../../rigs/pony';
import type { FuryArt } from '../art';
import { coatColours, PONY_JOINT, PONY_PALETTE } from './palette';

/** What baking a coat takes: the page's render host, whose level scope keeps the bakes. */
export type CoatPainter = Pick<RenderHost, 'renderer' | 'passes' | 'scope'>;

/** A coat's copy of a frame, as games/fury/src/rigs/pony.ts#coatFrame names it. */
const COAT_FRAME = /^coats\/([a-z]+)\/(.+)$/;
const FACE_FRAME = /^faces\/(.+)$/;

// Wide coat parts share one square. Legs and faces keep the smaller
// targets the hats and other effects reuse.
const BODY_SCRATCH = { width: 512, height: 512 };

function isCoat(name: string | undefined): name is PonyCoat {
  return PONY_COATS.some((coat) => coat === name);
}

function faceOf(name: string | undefined): PonyFace | null {
  return PONY_FACES.find((face) => face === name) ?? null;
}

function seam(frame: string, art: Texture) {
  switch (frame) {
    case 'sprites/straightLeg':
    case 'sprites/bentLeg':
      return { uLeg: 1 };
    case 'forelock/0':
      return { uNeck: 1 };
    // Each painted ear meets the mane and helmet at different points.
    case 'sprites/head':
      return {
        uHeadSize: [art.width, art.height],
        uEar: [0.27, 0.47, 0.205, 0.103],
      };
    case 'faces/smirk':
      return { uEar: [0.206, 0.418, 0.295, 0.17] };
    default:
      return null;
  }
}

/**
 * The textures the pony rig's frames draw: 'sprites/…' and 'faces/…' are
 * Fury's pictures, and 'coats/<coat>/…' the same picture baked once through
 * PONY_PALETTE in that coat. Without a painter (the pose trace draws off
 * stage) a coat's frames show the art as drawn.
 */
export class PonyArt {
  private readonly art: FuryArt;
  private readonly painter: CoatPainter | null;
  private readonly baked = new Map<string, Texture>();
  private coat: PonyCoat | null = null;
  private scope: GpuScope | null = null;

  constructor(art: FuryArt, painter: CoatPainter | null) {
    this.art = art;
    this.painter = painter;
  }

  /** A tour stays on one host level. Keep the targets through the three fights in this coat, then retire them together. */
  wear(coat: PonyCoat) {
    if (this.coat === coat) return false;
    this.coat = coat;
    this.scope?.dispose();
    this.scope = null;
    this.baked.clear();
    return true;
  }

  /** The texture of rig frame `frame`; throws a RangeError for one the pony rig does not draw. */
  readonly frame = (frame: string): Texture => {
    const coat = COAT_FRAME.exec(frame);
    if (coat === null)
      return this.coated('buttercup', frame, this.picture(frame));
    const [, name, drawn = ''] = coat;
    if (!isCoat(name))
      throw new RangeError(
        `pony frame ${frame} names no coat of ${PONY_COATS.join(', ')}`,
      );
    return this.coated(name, drawn, this.picture(drawn));
  };

  /** Only the mane, ears, neck and eyelids take the dye. */
  detail(coat: PonyCoat, cell: number) {
    const texture = this.art.cutout('forelock', cell);
    if (cell > 4) return texture;
    return this.coated(coat, 'forelock/' + cell, texture);
  }

  private picture(frame: string): Texture {
    const face = FACE_FRAME.exec(frame);
    if (face === null) return this.art.get('/art/' + frame + '.webp');
    const id = faceOf(face[1]);
    if (id === null)
      throw new RangeError(
        `pony frame ${frame} names no face of ${PONY_FACES.join(', ')}`,
      );
    return this.art.face(id);
  }

  /** `frame` in `coat`, baked the first time it is asked for. */
  private coated(coat: PonyCoat, frame: string, art: Texture): Texture {
    const painter = this.painter;
    if (painter === null) return art;
    const edge = seam(frame, art);
    if (!edge && coat === 'buttercup') return art;
    const key = coat + '/' + frame;
    const known = this.baked.get(key);
    if (known !== undefined) return known;
    const scope = (this.scope ??= painter.scope('level').child('coat'));
    const scratch =
      art.width > BODY_SCRATCH.width / 2 ? BODY_SCRATCH : undefined;
    const made =
      coat === 'buttercup'
        ? bake(painter, scope, art, PONY_JOINT, edge ?? {}, scratch)
        : bake(
            painter,
            scope,
            art,
            PONY_PALETTE,
            { ...coatColours(coat), ...edge },
            scratch,
          );
    this.baked.set(key, made);
    return made;
  }
}
