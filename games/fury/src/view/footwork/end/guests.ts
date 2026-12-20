import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { STEP } from '../../../sim/tuning';
import type { FootCode } from '../../../sim/types/footwork';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { FootworkContact, type ContactGrid } from '../contact';
import type { EndAct, FinaleFrame } from './stage';

/** The cup peels upward on the second stroke. Its rim and its passengers share one centre. @hot */
export function pocketY(f: FinaleFrame) {
  return (
    f.h * (0.62 - 0.135 * ease.smoothstep((f.age - f.first - 0.32) / 0.31))
  );
}

function guestLane(direction: number, index: number) {
  return direction || (index % 2 === 0 ? -1 : 1);
}

class Guest extends Sprite {
  private anchorX = 0;
  private anchorY = 0;
  private tall = 0;
  private at = 0;
  private lane = 0;
  private place = 0;
  private readonly point = new FootworkContact();

  private readonly spark: Texture;

  constructor(sheep: Texture, spark: Texture) {
    super({ texture: sheep, label: 'launched guest', visible: false });
    this.anchor.set(0.5);
    this.spark = spark;
  }

  enrol(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    tick: number,
    lane: number,
    place: number,
  ) {
    this.texture = texture && texture.width > 1 ? texture : this.spark;
    this.at = tick * STEP;
    this.point.set(x, y, tall);
    this.lane = lane;
    this.place = place;
  }

  /** A player can turn the phone between impact and landing. @hot */
  project(f: FinaleFrame, side: Side, unit: number, grid?: ContactGrid) {
    const width = f.w * unit;
    const height = f.h * unit;
    if (!this.point.project(width, height, grid)) return;
    this.anchorX = (this.point.x / width - 0.5) * -side;
    this.anchorY = this.point.y / height;
    this.tall = this.point.tall / unit;
  }

  /** The sheep enter in opposing files; the innermost ones are hit first. @hot */
  rehearsal(f: FinaleFrame) {
    const t = f.age - this.at;
    const arrival = ease.outCubic((f.age - this.place * 0.025) / 0.31);
    const stagger = this.place % 2;
    this.anchorX =
      this.lane * (0.116 + 0.059 * this.place + 0.51 * (1 - arrival));
    this.anchorY =
      0.726 +
      0.085 * stagger +
      (t < 0 ? 0.012 * Math.sin(t * 12 + this.place) : 0);
    this.tall = 70 + 8 * stagger;
  }

  /** A golf ball curves around the gravity well. A peck catches its victim in the descending jaw. @hot */
  private caught(
    f: FinaleFrame,
    x: number,
    y: number,
    dir: number,
    u: number,
    golf: boolean,
  ) {
    const curve = 4 * u * (1 - u);
    const tip = golf ? 0.268 : 0.207 * dir;
    const drop = golf ? pocketY(f) : f.h * (0.6 - 0.27 * u);
    const spin = dir * curve * 58;
    this.position.set(
      x + (tip * f.w - x) * u + spin * Math.cos(8 * u),
      y + (drop - y) * u + spin * Math.sin(8 * u) - curve * 65,
    );
    this.rotation = dir * u * (golf ? 10 : -3.8);
  }

  /** A line of portraits winds in like thread before the zip closes over the last one. @hot */
  private stitched(f: FinaleFrame, x: number, y: number, u: number) {
    const twist = (this.place % 2 === 0 ? 1 : -1) * Math.PI * u;
    const curl = Math.sin(Math.PI * u);
    const px = x * (1 - u);
    const py = (y - 0.51 * f.h) * (1 - u);
    const knot = 0.65 - 0.27 * u;
    this.position.set(
      px + Math.sin(twist) * curl * 34,
      f.h * knot * u +
        (y - py * u) * (1 - u) +
        curl * 27 * Math.sin(this.place * 2.6),
    );
    this.rotation = twist * 1.38;
  }

  /** A glancing blow sends the body through a cartwheel. Meteors punt it out of the opposite corner. @hot */
  private bounce(
    f: FinaleFrame,
    x: number,
    y: number,
    dir: number,
    u: number,
    meteor: boolean,
  ) {
    const rise = 4 * u * (1 - u);
    const lift = Math.min(
      y * 0.72,
      f.h * (meteor ? 0.49 : 0.29) + this.place * 11,
    );
    const range = meteor ? 0.28 * dir : -0.43 * dir;
    this.position.set(x + range * f.w * u, y - rise * lift - 38 * u);
    this.rotation = dir * (meteor ? 8.6 : -6.8) * u;
  }

  /** A survivor still recoils on stage. Leave one short glint at contact. @hot */
  private glance(f: FinaleFrame, age: number) {
    this.visible = age >= 0 && age < 0.18;
    if (!this.visible) return;
    const u = age / 0.18;
    const size = Math.max(36, Math.min(74, this.tall * 0.48));
    const scale = size / Math.max(1, this.texture.height);
    this.position.set(this.anchorX * f.w, this.anchorY * f.h);
    this.scale.set(scale * (0.61 + 0.78 * ease.outQuad(u)), scale * (1.24 - u));
    this.rotation = Math.sign(this.anchorX) * (0.32 - 0.65 * u);
    this.alpha = 1 - ease.inQuad(u);
  }

  /** Each captured portrait begins at its actual centre, including on the first mirrored frame. @hot */
  act(code: FootCode, f: FinaleFrame, practice: boolean, role: EndAct) {
    const t = f.age - this.at;
    if (this.texture === this.spark) return this.glance(f, t);
    const zip = code === 'LRXRR.RX';
    const duration = zip
      ? 0.305 + 0.025 * (this.place % 5)
      : 0.46 + 0.05 * (this.place % 3);
    this.visible = (practice || t >= 0) && t < duration;
    if (!this.visible) return;
    const u = ease.linear(t / duration);
    const x = this.anchorX * f.w;
    const y = this.anchorY * f.h;
    const dir = x < 0 ? -1 : 1;
    const size = Math.min(this.tall, Math.max(1, 1.71 * (f.h - y)));
    const shrink =
      ((1 - ease.inQuad(u)) * size) / Math.max(1, this.texture.height);
    this.scale.set(-dir * shrink, shrink);
    this.alpha = 1 - ease.smoothstep((u - 0.82) / 0.18);
    if (role.carry) return role.carry(this, f, x, y, u, this.at, this.place);
    if (zip) return this.stitched(f, x, y, u);
    if (code === 'LRXRR.RR' || code === 'LRXRR.LRL')
      return this.caught(f, x, y, dir, u, code === 'LRXRR.RR');
    this.bounce(f, x, y, dir, u, code === 'LRXRR.LLR');
  }
}

/** One bounded cast travels between sets. No texture or live enemy changes hands. */
export class FinaleCast {
  readonly view = new Container({ label: 'the unfortunate' });
  private readonly seats;
  private readonly sheep;
  private count = 0;
  private code: FootCode = 'LRXRR.LL';
  private practice = false;

  constructor(art: FuryArt) {
    this.sheep = art.actor('sheep');
    const spark = art.cutout('bunker', 3);
    this.seats = Array.from({ length: 16 }, () =>
      this.view.addChild(new Guest(this.sheep, spark)),
    );
  }

  start(code: FootCode, f: FinaleFrame, practice: boolean) {
    this.practice = practice;
    this.code = code;
    if (!practice) return;
    let left = 0;
    let right = 0;
    for (const strike of f.score.strikes) {
      const n = strike.count === 'all' ? 12 : strike.count;
      for (let i = 0; i < n; i++) {
        const lane = guestLane(strike.side, i);
        const place = lane === -1 ? left++ : right++;
        this.seats[this.count++]?.enrol(
          0,
          0,
          0,
          this.sheep,
          strike.tick,
          lane,
          place,
        );
      }
    }
  }

  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
    tick: number,
  ) {
    if (this.practice) this.clear();
    const seat = this.seats[this.count];
    if (!seat) return;
    seat.enrol(x, y, tall, texture, tick, 0, this.count + strike);
    this.count++;
  }

  clear() {
    for (const seat of this.seats) {
      seat.visible = false;
      seat.texture = this.sheep;
    }
    this.practice = false;
    this.count = 0;
  }

  /** @hot */
  perform(
    f: FinaleFrame,
    side: Side,
    unit: number,
    role: EndAct,
    grid?: ContactGrid,
  ) {
    for (let i = 0; i < this.count; i++) {
      const guest = this.seats[i];
      if (!guest) continue;
      if (this.practice) guest.rehearsal(f);
      else guest.project(f, side, unit, grid);
      guest.act(this.code, f, this.practice, role);
    }
  }
}
