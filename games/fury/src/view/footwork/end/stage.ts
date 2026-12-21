import {
  Container,
  Graphics,
  MeshSimple,
  type Sprite,
  type Texture,
} from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { STEP } from '../../../sim/tuning';
import { commandShow } from '../../../sim/types/command';
import type { FootCode } from '../../../sim/types/footwork';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import type { ContactGrid } from '../contact';

/** Crowds beyond these seats keep their regular exits. */
export const FINALE_SEATS = 16;

/** Stage coordinates put the top edge at zero and the pony on the centreline. */
export class FinaleFrame {
  w = 0;
  h = 0;
  age = 0;
  first = 0;
  second = 0;
  third = 0;
  last = 0;
  score = commandShow('LRXRR.LL');

  floor = 0;
  unit = 1;
  private readonly track = Array.from({ length: FINALE_SEATS }, () => ({
    strike: -1,
    x: 0,
    y: 0,
    tall: 0,
    held: false,
  }));
  private count = 0;
  private readonly next = { strike: -1, x: 0, y: 0, tall: 0, held: false };

  /** Transform the forecast and all landed positions before the moving props are posed. @hot */
  begin(unit: number, mirror: number, grid?: ContactGrid) {
    this.count = 0;
    this.unit = unit;
    this.floor = grid
      ? grid.ground / unit
      : this.h * (this.h > this.w ? 0.83 : 0.76);
    const lead = grid?.lead;
    const next = this.next;
    next.strike = lead?.strike ?? -1;
    if (!lead || !grid || lead.strike < 0) return;
    const scale = grid.zoom / unit;
    next.x = lead.x * scale * mirror;
    next.y = this.floor + lead.y * scale;
    next.tall = lead.h * scale;
  }

  /** Authoritative contacts and the Practice flock are in the same local frame. @hot */
  mark(strike: number, x: number, y: number, tall: number, held: boolean) {
    const slot = this.track[this.count];
    if (!slot) return;
    slot.strike = strike;
    slot.x = x;
    slot.y = y;
    slot.tall = tall;
    slot.held = held;
    this.count++;
  }

  /** Slot zero can lead its swing. A missed follow-up never inherits a previous guest. @hot */
  aim(strike: number, rank = 0) {
    const first = rank === 0;
    for (let i = 0; i < this.count; i++) {
      const point = this.track[i];
      if (!point || point.strike !== strike) continue;
      if (rank === 0) return point;
      rank--;
    }
    if (first && this.next.strike === strike) return this.next;
    return undefined;
  }

  /** Glances and predictions may steer a swing but cannot leave a severed head in it. @hot */
  held(strike: number) {
    for (let i = 0; i < this.count; i++) {
      const point = this.track[i];
      if (point?.strike === strike && point.held) return true;
    }
    return false;
  }

  /** A sweep takes its first actual casualty on each side of the split. @hot */
  flank(side: number) {
    for (let i = 0; i < this.count; i++) {
      const point = this.track[i];
      if (point?.held && (point.x < 0 ? -1 : 1) === side) return point;
    }
    return undefined;
  }

  /** Active contact through the recovery, until the next wind-up starts. @hot */
  contact(lead: number) {
    if (this.age < this.second - lead) return this.first;
    return this.age < this.last - lead ? this.second : this.last;
  }

  setScore(code: FootCode) {
    this.age = -1;
    const score = (this.score = commandShow(code));
    this.first = (score.strikes[0]?.tick ?? 0) * STEP;
    this.last = (score.ticks - 1) * STEP;
    this.second = (score.strikes[1]?.tick ?? score.ticks - 1) * STEP;
    this.third = (score.strikes[2]?.tick ?? score.ticks - 1) * STEP;
  }
}

/** Painting cut from the twelve-part theatrical sheet. */
export function endCel(
  art: FuryArt,
  layer: Container,
  cell: number,
  tall: number,
  label: string,
) {
  const part = layer.addChild(pictureOf(art.stuntProp('LRXRR', cell), tall));
  part.label = label;
  return part;
}

/** Loose eyeballs borrow one texture but rotate independently. */
export function propEyes(art: FuryArt, parent: Container, size: number) {
  const texture = art.common('sprites/eye');
  return [
    parent.addChild(pictureOf(texture, size)),
    parent.addChild(pictureOf(texture, size)),
  ] as const;
}

/** Persistent back and front stages leave room for the actual contacts in between. */
export abstract class EndAct {
  readonly view = new Container();
  protected readonly rear = this.view.addChild(new Container());
  protected readonly front = this.view.addChild(new Container());
  abstract pose(f: FinaleFrame): void;
  /** Time from first contact through the last visible recoil. @hot */
  carryDuration(place: number) {
    return 0.46 + 0.05 * (place % 3);
  }
  /** A moving prop can carry the guest from its real contact into the act. */
  abstract carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
    seat: number,
  ): void;
}

/** Each cut owns its vertices and borrows the texture from FuryArt. */
export function endMesh(
  texture: Texture,
  label: string,
  uvs: Float32Array,
  indices: Uint32Array,
  vertices = new Float32Array(uvs.length),
) {
  const mesh = new MeshSimple({ texture, label, vertices, uvs, indices });
  mesh.autoUpdate = false;
  const geometry = mesh.geometry;
  geometry.batchMode = 'batch';
  mesh.once('destroyed', () => geometry.destroy(true));
  return mesh;
}

/** Keep two moving halves registered to one cut, even when actors separate their layers. */
export function splitPainting(
  texture: Texture,
  seam: ReadonlyArray<readonly [number, number]>,
  top: string,
  base: string,
) {
  return {
    top: stageHinge(texture, top, seam, 'upper'),
    base: stageHinge(texture, base, seam, 'lower'),
  };
}

/** Split a painting along its actual ink. Each piece keeps the same pivot when it opens. */
export function stageHinge(
  texture: Texture,
  label: string,
  seam: ReadonlyArray<readonly [number, number]>,
  half: 'upper' | 'lower',
) {
  const uvs = new Float32Array(4 * seam.length);
  const indices = new Uint32Array(6 * (seam.length - 1));
  const p = new Float32Array(uvs.length);
  for (const [i, [x, y]] of seam.entries()) {
    const above = half === 'upper' ? 0 : y;
    const below = half === 'upper' ? y : 288;
    const c = 2 * i;
    p.set([x - 144, above - 144, x - 144, below - 144], 4 * i);
    uvs.set([x / 288, above / 288, x / 288, below / 288], 4 * i);
    if (i > 0) indices.set([c - 2, c - 1, c, c, c - 1, c + 1], (i - 1) * 6);
  }
  return endMesh(texture, label, uvs, indices, p);
}

/** Loose accents, drawn once and released from a moving joint rather than painted on the screen. */
export class FinaleScatter {
  private readonly props;
  constructor(
    art: FuryArt,
    parent: Container,
    items: readonly ('eye' | 'bone' | 'tooth' | 'spark' | 'heart' | 'brain')[],
  ) {
    this.props = items.map((item, i) => {
      const part =
        item === 'spark'
          ? this.star()
          : pictureOf(
              art.common(
                item === 'eye' || item === 'bone'
                  ? `sprites/${item}`
                  : `carnage/${item}`,
              ),
              100,
            );
      part.label = item;
      parent.addChild(part);
      return {
        part,
        base: part.scale.x,
        speed: 0.42 + 0.095 * (i % 3),
        angle: i * 2.4 - 1.4,
        size: item === 'spark' ? 0.24 : 0.31 + 0.069 * (i % 4),
      };
    });
  }

  private star() {
    const star = new Graphics();
    star.context.batchMode = 'batch';
    star
      .poly([0, -54, 11, -13, 44, -6, 12, 9, 4, 57, -11, 13, -49, 4, -13, -10])
      .fill(0xffcb3f)
      .stroke({ color: 0x501f24, width: 7, join: 'round' });
    star
      .poly([1, -32, 6, -7, 22, -4, 3, 3, -4, 22, -5, 2, -22, 3, -7, -5])
      .fill(0xfff7bf);
    return star;
  }

  /** Tangent speed varies by fragment. Gravity takes over on the descent. @hot */
  fly(t: number, x: number, y: number, radius: number, scale = 1) {
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (!p) continue;
      const { part, angle, speed, size } = p;
      const u = (t - (i % 3) * 0.015) / speed;
      part.visible = u >= 0 && u < 1;
      if (!part.visible) continue;
      const distance = radius * ease.outQuad(u);
      part.position.set(
        x + Math.cos(angle) * distance,
        y +
          Math.sin(angle) * distance * 0.48 +
          radius * (1.54 * u * u - 1.25 * u),
      );
      part.rotation = angle + (i % 2 ? 1 : -1) * u * (3 + i * 0.6);
      part.alpha = 1 - ease.smoothstep((u - 0.64) / 0.36);
      part.scale.set(p.base * scale * size * (1 - 0.62 * u));
    }
  }
}
