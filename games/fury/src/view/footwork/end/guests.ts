import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { STEP } from '../../../sim/tuning';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { FootworkContact, type ContactGrid } from '../contact';
import { type EndAct, type FinaleFrame, FINALE_SEATS } from './stage';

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
  private strike = 0;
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
    strike: number,
  ) {
    this.strike = strike;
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
    this.tall = 70 + 8 * stagger;
    this.anchorY =
      (f.floor - this.tall * 0.51 - 15 * stagger) / f.h +
      (t < 0 ? 0.012 * Math.sin(t * 12 + this.place) : 0);
  }

  /** @hot */
  mark(f: FinaleFrame) {
    f.mark(
      this.strike,
      this.anchorX * f.w,
      this.anchorY * f.h,
      this.tall,
      this.texture !== this.spark && f.age >= this.at,
    );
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
  act(f: FinaleFrame, practice: boolean, role: EndAct, seat: number) {
    const t = f.age - this.at;
    if (this.texture === this.spark) return this.glance(f, t);
    const duration = role.carryDuration(this.place);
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
    role.carry(this, f, x, y, u, this.at, this.place, seat);
  }
}

/** One bounded cast travels between sets. No texture or live enemy changes hands. */
export class FinaleCast {
  readonly view = new Container({ label: 'the unfortunate' });
  private readonly seats;
  private readonly sheep;
  private count = 0;
  private practice = false;

  constructor(art: FuryArt) {
    this.sheep = art.actor('sheep');
    const spark = art.cutout('bunker', 3);
    this.seats = Array.from({ length: FINALE_SEATS }, () =>
      this.view.addChild(new Guest(this.sheep, spark)),
    );
  }

  start(f: FinaleFrame, practice: boolean) {
    this.practice = practice;
    if (!practice) return;
    let left = 0;
    let right = 0;
    for (const [index, strike] of f.score.strikes.entries()) {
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
          index,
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
    if (!seat) return false;
    seat.enrol(x, y, tall, texture, tick, 0, this.count + strike, strike);
    this.count++;
    return true;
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
  prepare(f: FinaleFrame, side: Side, unit: number, grid?: ContactGrid) {
    for (let i = 0; i < this.count; i++) {
      const guest = this.seats[i];
      if (!guest) continue;
      if (this.practice) guest.rehearsal(f);
      else guest.project(f, side, unit, grid);
      guest.mark(f);
    }
  }

  /** @hot */
  perform(f: FinaleFrame, role: EndAct) {
    for (let i = 0; i < this.count; i++) {
      this.seats[i]?.act(f, this.practice, role, i);
    }
  }
}
