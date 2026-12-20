import { Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, endMesh, type FinaleFrame, FinaleScatter } from '../end/stage';
import { pipeCel } from './plumbing';

const COLS = 10;
const ROWS = 9;

class Wingbeat {
  readonly bird;
  private readonly rest;
  private readonly weights;

  constructor(art: FuryArt) {
    const count = (COLS + 1) * (ROWS + 1);
    const uv = new Float32Array(count * 2);
    const p = new Float32Array(uv.length);
    const index = new Uint32Array(COLS * ROWS * 6);
    this.weights = new Float32Array(count);
    let j = 0;
    for (let row = 0; row <= ROWS; row++)
      for (let col = 0; col <= COLS; col++) {
        const k = row * (COLS + 1) + col;
        const x = col / COLS;
        const y = row / ROWS;
        uv.set([x, y], 2 * k);
        p.set([x * 288 - 144, y * 288 - 144], 2 * k);
        this.weights[k] =
          ease.smoothstep((0.551 - x) / 0.455) *
          ease.smoothstep((0.512 - y) / 0.378);
        if (row === ROWS || col === COLS) continue;
        const b = k + COLS + 1;
        index.set([k, k + 1, b, b, k + 1, b + 1], j);
        j += 6;
      }
    this.rest = p.slice();
    this.bird = endMesh(
      art.stuntProp('LRLLX', 6),
      'delivery pigeon',
      uv,
      index,
      p,
    );
    this.bird.pivot.set(0, 88);
    this.bird.scale.set(0.564);
  }

  /** Only the flight feathers bend. Helmet, eyes and both talons keep their painted lengths. @hot */
  flap(t: number, effort: number) {
    const beat = Math.sin(24 * t - 1.39 * effort);
    const lift = beat * (19 + 14 * effort);
    const p = this.bird.geometry.positions;
    for (let i = 0; i < this.weights.length; i++) {
      const w = this.weights[i] ?? 0;
      p[2 * i] = (this.rest[2 * i] ?? 0) + w * beat * 8;
      p[2 * i + 1] = (this.rest[2 * i + 1] ?? 0) + w * lift;
    }
    this.bird.geometry.getBuffer('aPosition').update();
  }
}

class Sling {
  readonly rope;
  private readonly x;
  private readonly y;

  constructor(label: string, x: number, y: number) {
    this.x = x;
    this.y = y;
    const line = (this.rope = new Graphics({ label }));
    line.context.batchMode = 'batch';
    line.moveTo(0, 0).lineTo(0, 100).stroke({ width: 9, color: 0x452535 });
    line.moveTo(0, 0).lineTo(0, 100).stroke({ width: 5, color: 0xffbd49 });
    for (let i = 6; i < 95; i += 11) line.moveTo(-2, i).lineTo(2, i + 5);
    line.stroke({ width: 2.5, color: 0x8d3e31 });
    line.circle(0, 100, 6).fill(0xffc536).stroke({ width: 3, color: 0x5f2132 });
  }

  /** Both straps share the talons. Their other ends stay pinned to the porcelain until the drop. @hot */
  hook(bird: Wingbeat['bird'], seat: Sprite, hold: number, release: number) {
    const rope = this.rope;
    rope.visible = release < 1 && hold > 0;
    const c = Math.cos(seat.rotation) * seat.scale.x;
    const s = Math.sin(seat.rotation) * seat.scale.y;
    const dx = seat.x + this.x * c - this.y * s - bird.x;
    const dy = seat.y + this.x * s + this.y * c - bird.y;
    rope.position.copyFrom(bird.position);
    rope.rotation = -Math.atan2(dx, dy) + Math.sign(this.x) * release * 0.507;
    rope.scale.y = (Math.hypot(dx, dy) / 100) * hold * (1 - release);
  }
}

/** The bird anchors a load, drags it over a second queue and lets go above the first. */
export class StoolPigeon extends EndAct {
  private readonly wing;
  private readonly seat;
  private readonly frontStrap;
  private readonly backStrap;
  private readonly sparks;
  private readonly loose;
  private readonly roll;

  constructor(art: FuryArt) {
    super();
    this.wing = new Wingbeat(art);
    this.frontStrap = new Sling('front sling', -84, 10);
    this.backStrap = new Sling('back sling', 95, -71);
    this.rear.addChild(this.backStrap.rope);
    this.seat = pipeCel(art, this.rear, 7, 157, 'porcelain throne');
    this.rear.addChild(this.frontStrap.rope, this.wing.bird);
    this.sparks = new FinaleScatter(art, this.front, [
      'spark',
      'bone',
      'tooth',
      'spark',
      'eye',
      'spark',
    ]);
    this.loose = new FinaleScatter(art, this.front, [
      'tooth',
      'spark',
      'bone',
      'spark',
      'eye',
      'tooth',
      'bone',
      'spark',
    ]);
    this.roll = pipeCel(art, this.front, 11, 111, 'emergency roll');
  }

  /** A taut hop between the first two stops. The final fall starts from rest, under gravity. @hot */
  private ferry(f: FinaleFrame, rise: number, drop: number) {
    const enter = ease.outCubic(f.age / 0.25);
    const hop = ease.smoothstep((f.age - f.first) / (f.second - f.first));
    const slam =
      ventImpulse(f.age, f.first - 0.135, f.first, f.first + 0.113) +
      ventImpulse(f.age, f.second - 0.105, f.second, f.second + 0.151);
    const bounce = ventImpulse(f.age, f.last, f.last + 0.163, f.last + 0.409);
    const wobble = 4 * rise * (1 - rise);
    const swing = -0.202 + 0.413 * hop - 0.424 * rise;
    const tilt = 0.107 * (1 - 2 * hop) + 0.143 * rise;
    this.seat.position.set(
      swing * f.w - 129 * (1 - enter) - 27 * wobble,
      f.h *
        (0.55 +
          0.074 * slam -
          0.147 * 4 * hop * (1 - hop) -
          0.183 * rise +
          0.337 * drop -
          0.078 * bounce),
    );
    this.seat.rotation = tilt - 0.203 * wobble + 0.221 * bounce;
    this.seat.scale.set((158 - 16 * rise + 87 * drop) / 288);
    this.seat.alpha = enter;
  }

  /** The sudden loss of weight pulls the courier up and free across the other lane. @hot */
  private fly(f: FinaleFrame, rise: number, release: number) {
    const bird = this.wing.bird;
    const arrive = ease.outCubic(f.age / 0.293);
    const escape = ease.outQuad((f.age - release) / 0.645);
    const weight = 4 * rise * (1 - rise);
    const hoist = ease.outCubic((f.age - 0.107) / 0.191);
    const retract = ease.outQuad((f.age - release) / 0.197);
    const feet = Math.max(145, this.seat.y - 105 - 31 * weight);
    const base = feet + (143 - feet) * retract;
    bird.position.set(
      this.seat.x +
        11 +
        23 * weight -
        178 * (1 - arrive) +
        f.w * 0.668 * escape,
      base + 8 * Math.sin(12 * f.age) - 9 * weight + 43 * escape * escape,
    );
    bird.rotation =
      0.092 * Math.sin(14 * f.age) - 0.119 * weight + 0.22 * escape;
    bird.alpha = arrive;
    this.wing.flap(f.age, weight);
    this.frontStrap.hook(bird, this.seat, hoist, retract);
    this.backStrap.hook(bird, this.seat, hoist, retract);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const release = f.last - 0.342;
    const rise = ease.smoothstep(
      (f.age - f.second - 0.068) / (release - f.second - 0.068),
    );
    const drop = ease.inQuad((f.age - release) / (f.last - release));
    this.ferry(f, rise, drop);
    this.fly(f, rise, release);
    const gate = f.age < f.second - 0.012 ? f.first : f.second;
    const t = f.age - f.last;
    this.sparks.fly(
      f.age - gate,
      (gate === f.first ? -0.202 : 0.211) * f.w,
      0.697 * f.h,
      141,
    );
    this.loose.fly(t, -0.213 * f.w, 0.689 * f.h, 196, 1.39);
    const shoot = ease.outQuad(t / 0.458);
    this.roll.visible = t >= 0;
    this.roll.position.set(
      f.w * (-0.19 + 0.465 * shoot),
      f.h * (0.663 - 0.327 * 4 * shoot * (1 - shoot)),
    );
    this.roll.rotation = 8 * shoot;
    this.roll.scale.set(0.381 * ease.outBack(shoot * 3));
  }

  /** The final three go flat before springing back at different angles. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const squash = at === f.last ? ventImpulse(u, 0, 0.187, 0.534) : 0;
    const fly = at === f.last ? ease.linear((u - 0.133) / 0.867) : u;
    const dir = at === f.second ? -1 : 1;
    guest.position.set(
      x + f.w * dir * fly * (0.296 + 0.053 * (place % 3)),
      y + 17 * squash - Math.min(0.42 * f.h, y * 0.712) * 4 * fly * (1 - fly),
    );
    guest.scale.y *= 1 - 0.845 * squash;
    guest.scale.x *= 1 + 0.259 * squash;
    guest.rotation = dir * 6.4 * fly;
  }
}
