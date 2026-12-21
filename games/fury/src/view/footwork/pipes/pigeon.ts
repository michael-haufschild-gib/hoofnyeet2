import { Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, endMesh, type FinaleFrame, FinaleScatter } from '../end/stage';
import { pipeBurst, pipeCel } from './plumbing';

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
    const c = Math.cos(seat.rotation),
      s = Math.sin(seat.rotation);
    const x = this.x * seat.scale.x,
      y = this.y * seat.scale.y;
    const dx = seat.x + x * c - y * s - bird.x;
    const dy = seat.y + x * s + y * c - bird.y;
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
    const first = f.aim(0),
      second = f.aim(1),
      last = f.aim(2);
    const t = f.age - f.last;
    const enter = ease.smoothstep((f.age - f.first + 0.32) / 0.32);
    const hop = ease.smoothstep((f.age - f.first) / (f.second - f.first));
    const skid = ease.smoothstep((t + 0.325) / 0.325);
    const tuck = ease.smoothstep((f.age - f.second) / 0.182);
    const pull = 4 * rise * (1 - rise);
    const sway = 4 * hop * (1 - hop);
    const thump = last ? ventImpulse(t, 0, 0.046, 0.123) : 0;
    const bounce = last ? ventImpulse(t, 0.062, 0.187, 0.361) : 0;
    const tilt =
      -0.153 * (1 - 2 * hop) - 0.124 * rise - 0.19 * pull + 0.169 * bounce;
    const size = (166 - 16 * rise + 84 * drop) / 288;
    const left = (first?.x ?? -141) * enter - (f.w / 2 + 204) * (1 - enter);
    const right = second?.x ?? 143;
    const x = left + (right - left) * ease.smoothstep((hop - 0.22) / 0.56);
    const aim = -123 + ((last?.x ?? -123) + 123) * skid;
    const ty = first?.y ?? f.floor - 44;
    const cross = ty + ((second?.y ?? f.floor - 48) - ty) * hop;
    const base = cross - 112 * size * Math.cos(tilt);
    const perch = Math.max(153, f.floor * 0.341);
    const settle = ease.outQuad(t / 0.103);
    const target = last?.y ?? f.floor - 41;
    const foot = target + (f.floor - 17 - target) * settle - 45 * bounce;
    const high = base + (perch - base) * rise;
    const stretch = size * (1 - 0.34 * thump);
    const land = foot - 112 * stretch * Math.cos(tilt);
    this.seat.scale.set(size * (1 + 0.28 * thump), stretch);
    this.seat.position.set(
      x +
        (aim - x) * ease.smoothstep((rise - 0.59) / 0.41) +
        41 * pull +
        112 * stretch * Math.sin(tilt),
      high +
        (land - high) * drop -
        Math.min(f.floor - 255, 279) * sway -
        71 * (1 - enter) -
        22 * tuck * (1 - rise),
    );
    this.seat.rotation = tilt;
  }

  /** The sudden loss of weight pulls the courier up and free across the other lane. @hot */
  private fly(f: FinaleFrame, rise: number, release: number) {
    const bird = this.wing.bird;
    const arrive = ease.outCubic(f.age / 0.293);
    const escape = ease.outQuad((f.age - release) / 0.645);
    const weight = 4 * rise * (1 - rise);
    const hoist = ease.outCubic((f.age - 0.107) / 0.191);
    const retract = ease.outQuad((f.age - release) / 0.197);
    const feet = Math.max(118, this.seat.y - 105 - 31 * weight);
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
    const first = f.age < f.second;
    const t = f.age - f.last;
    pipeBurst(
      f,
      this.sparks,
      first ? 0 : 1,
      f.age - (first ? f.first : f.second),
      141,
    );
    pipeBurst(f, this.loose, 2, t, 196, 1.39);
    const shoot = ease.smoothstep(t / 0.489);
    this.roll.visible = f.held(2);
    this.roll.position.set(
      this.seat.x - 19 + f.w * 0.489 * shoot,
      this.seat.y - 11 - (f.floor - 242) * 4 * shoot * (1 - shoot),
    );
    this.roll.rotation = 8 * shoot;
    this.roll.scale.set(0.381 * ease.outBack(shoot * 3));
  }

  /** A pair dangles under the load. The last three spring out from under the plinth. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    if (at !== f.last) {
      const hook = ease.outQuad(u / 0.29);
      const swing = Math.sin(9 * u + place * 2);
      const lean = Math.min(1, Math.max(-1, this.seat.x / 68));
      guest.position.set(
        x + (this.seat.x - x + lean * (35 + 24 * swing)) * hook,
        y + (this.seat.y - y + 35 + 14 * Math.cos(9 * u)) * hook,
      );
      guest.rotation = (Math.PI + 0.45 * swing) * hook;
      return;
    }
    const squash = ventImpulse(u, 0, 0.187, 0.534);
    const fly = ease.linear((u - 0.133) / 0.867);
    const fan = (place % 3) - 1;
    guest.position.set(
      x + f.w * (0.318 + 0.22 * fan) * ease.inOutQuad(fly),
      y +
        (f.floor - 12 - y) * squash -
        Math.min(0.58 * f.floor, y * 0.74) * 4 * fly * (1 - fly) -
        86 * fly,
    );
    guest.scale.y *= 1 - 0.845 * squash;
    guest.scale.x *= 1 + 0.47 * squash;
    guest.rotation = (5.1 + fan * 1.2) * fly;
  }
}
