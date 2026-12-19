import type { Sprite, Texture } from 'pixi.js';
import { ease, type EaseName } from '../../../../../packages/core/src/index';
import { SHEETS } from '../../sim/content/roster';
import type { Side } from '../../sim/types/types';
import type { Remains } from '../players/fall';
import { pictureOf, type Acts } from '../gear/acts';
import type { FuryArt } from '../art';
import type { Layout } from '../stage';

/** Only a layout, the resident art and the level's timed pictures take part in the hit. */
export type OffalShow = {
  art: FuryArt;
  extras: Acts;
  stage: { layout: Layout };
};

/** The victim supplies the whole sheet, including its uncast aftermath poses. */
export type AftermathSheet =
  | 'blood-drive'
  | 'dentition'
  | 'haberdashery'
  | 'birdbrain';

/**
 * Positions in a kick facing right. Away is an offset from the moving
 * spray, up is height above the track. The ease belongs to the landing key.
 */
type Key = readonly [
  time: number,
  away: number,
  up: number,
  angle?: number,
  wide?: number,
  tall?: number,
  curve?: EaseName,
];
type Path = readonly [Key, Key, ...Key[]];

function between(a: number, b: number, k: number) {
  return a + (b - a) * k;
}

function segment(path: Path, index: number, t: number) {
  while (index + 1 < path.length && t > (path[index]?.[0] ?? t)) index++;
  return index;
}

/** A sprite track for the few large, legible pieces thrown by one blow. */
export class Spillage {
  readonly art: FuryArt;
  readonly body: Remains;
  readonly side: Side;
  readonly impact: number;
  private readonly extras: Acts;
  private readonly scale: number;
  private readonly drift: number;

  constructor(show: OffalShow, body: Remains, side: Side) {
    this.art = show.art;
    this.extras = show.extras;
    this.body = body;
    this.side = side;
    const layout = show.stage.layout;
    const clear = Math.max(layout.board.bottom, layout.sky.bottom);
    const room = (layout.ground - clear) / layout.zoom;
    this.scale = Math.min(1, Math.max(0.62, room / 242));
    this.impact = -body.y / this.scale;
    // Near the portrait edge let the spray curl back over the victim.
    // Above the pony it has to keep travelling out past the hat stack.
    const start = body.x * side;
    const center = Math.min(layout.span - 80, Math.max(173, start + 78));
    this.drift = center - start;
  }

  cell(sheet: AftermathSheet, index: number) {
    const size = SHEETS[sheet];
    const x = (index % 3) * size;
    const y = Math.floor(index / 3) * size;
    return this.art.frame('/arcade/' + sheet + '.webp', x, y, size, size);
  }

  private place(sprite: Sprite, size: number, t: number, a: Key, b: Key) {
    const k = ease[b[6] ?? 'linear']((t - a[0]) / (b[0] - a[0]));
    const travel = this.drift * ease.outQuad((t - 0.04) / 0.18);
    const x = travel + this.scale * between(a[1], b[1], k);
    const y = this.scale * between(a[2], b[2], k);
    sprite.position.set(this.body.x + this.side * x, -y);
    sprite.rotation = this.side * between(a[3] ?? 0, b[3] ?? 0, k);
    sprite.scale.set(
      this.side * size * between(a[4] ?? 1, b[4] ?? 1, k),
      size * between(a[5] ?? 1, b[5] ?? 1, k),
    );
  }

  /** Each piece owns one act so clearing a level also destroys all delayed pieces. */
  toss(texture: Texture, height: number, path: Path, fade = 0.065) {
    const sprite = pictureOf(texture, height * this.scale);
    const size = sprite.scale.y;
    const span = path.at(-1)?.[0] ?? path[1][0];
    let index = 1;
    this.extras.play(span, sprite, (k) => {
      const t = span * k;
      sprite.visible = t >= path[0][0];
      if (!sprite.visible) return;
      index = segment(path, index, t);
      const a = path[index - 1] ?? path[0];
      const b = path[index] ?? path[1];
      this.place(sprite, size, t, a, b);
      sprite.alpha = fade > 0 ? Math.min(1, (span - t) / fade) : 1;
    });
  }

  /** The wet slap on the second impact is local. The track already has a lasting stain. */
  splat(at: number, x: number, up: number) {
    this.toss(this.art.common('carnage/splat'), 27, [
      [at, x, up, 0, 0.26, 1.4],
      [at + 0.055, x, up, 0, 1.22, 0.8, 'outQuad'],
      [at + 0.16, x, up, 0, 0.96, 0.38],
      [at + 0.235, x, up, 0, 1.08, 0.26],
    ]);
  }
}
