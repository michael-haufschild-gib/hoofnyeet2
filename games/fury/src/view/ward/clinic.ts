import { Container, Point, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { SafetySign } from '../arena/sign';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import { costumePath } from '../players/program';
import { type FaceCover, wearMask } from './fittings';

const LAND = 0.275;
const SLAP = 0.895;
const GAP = 0.149;
const PUMP = SLAP + 2 * GAP;
const HEEL_X = 77;
const HEEL_Y = 11;
const TURN = 1.96;

/** A boot lands heel first in a pocket along the lower edge of the sign. */
class Sole {
  readonly foot: Sprite;
  private readonly seat: number;
  private readonly pin = new Point();
  private born = -5;
  private side = 1;

  constructor(art: FuryArt, board: Container, seat: number) {
    this.seat = seat;
    this.foot = stuntProp(art, 'spacing', board, 9, 57, 'severed foot');
    this.foot.visible = false;
  }

  book(
    t: number,
    ev: Extract<FuryEvent, { type: 'kick' }>,
    world: Container,
    board: Container,
  ) {
    this.born = t;
    this.side = ev.side;
    this.pin.set(ev.side * ev.d, -ev.y - 44);
    board.toLocal(this.pin, world, this.pin);
    this.foot.visible = true;
  }

  /** @hot */
  pose(time: number, wash: number) {
    const foot = this.foot;
    if (!foot.visible) return;
    const t = time - this.born;
    const kick = wash - SLAP - (2 - this.seat) * GAP;
    if (kick >= 0) {
      const u = ease.linear(kick / 0.53);
      foot.visible = u < 1;
      const push = kick < GAP ? Math.sin((Math.PI * kick) / GAP) : 0;
      foot.x = HEEL_X + 17 * push - (206 - this.seat * 56) * u * u;
      foot.y = HEEL_Y + 13 * push - 111 * u + 342 * u * u;
      foot.rotation = TURN + u * u * (6 + this.seat * 3.6);
      foot.scale.set(0.38 * (1 - u * u), 0.38 * (1 - u * u + 0.26 * push));
      return;
    }
    const p = ease.linear(t / LAND);
    const fly = ease.outQuad(p);
    const spring = ease.outBack((t - LAND) / 0.177) - 1;
    const sway = Math.sin(t * 5.5 + this.side) * 0.085;
    const strike = ease.linear(1 + kick / 0.28);
    const arc = 4 * strike * (1 - strike);
    const y = 119 + spring * 12 + Math.cos(t * 6.3) * 2;
    const x = (this.seat - 1) * 48;
    const pull = 1 - strike;
    foot.position.set(
      (this.pin.x * (1 - fly) + x * fly) * pull + HEEL_X * strike,
      (this.pin.y * (1 - p) + y * p - 281 * p * (1 - p)) * pull +
        HEEL_Y * strike -
        54 * arc,
    );
    foot.rotation =
      (sway + 0.15 * spring + this.side * 6.28 * (1 - fly)) * pull +
      TURN * strike;
    foot.scale.set(0.38 + 0.16 * (1 - fly) + 0.055 * arc, 0.38 + 0.07 * arc);
  }
}

/** A virus sits on a pump. One shove per sole, then the soap comes out red. */
class Dispenser {
  private readonly bottle = new Container({ label: 'hand sanitiser' });
  private readonly plunger: Sprite;
  private readonly germ: Sprite;
  private readonly drips: Sprite[] = [];
  private spraying = false;
  constructor(art: FuryArt, board: Container) {
    const sheet = costumePath('spacing');
    board.addChild(this.bottle);
    this.bottle.position.set(116, 154);
    this.bottle.scale.set(0.85);
    this.plunger = pictureOf(art.frame(sheet, 324, 289, 72, 23), 23);
    this.plunger.label = 'plunger';
    const bottle = pictureOf(art.frame(sheet, 324, 312, 72, 116), 116);
    bottle.y = -58;
    this.bottle.addChild(this.plunger, bottle);
    this.germ = stuntProp(art, 'spacing', board, 11, 76, 'covid');
    for (let i = 0; i < 11; i++) {
      const drop = pictureOf(art.common('carnage/droplet'), 21);
      drop.visible = false;
      this.drips.push(board.addChild(drop));
    }
  }

  /** @hot */
  frame(time: number, t: number) {
    const kick =
      t < SLAP || t > PUMP + GAP
        ? 0
        : Math.sin(Math.min(Math.PI, (Math.PI * ((t - SLAP) % GAP)) / GAP));
    const last = ease.linear((t - PUMP) / 0.73);
    const high = 4 * last * (1 - last);
    const blink = Math.sin(time * 5.2);
    this.plunger.position.set(0, -127 + 14 * kick);
    this.bottle.rotation = -0.034 * kick;
    const { germ } = this;
    germ.scale.set(0.52 + kick * 0.15, 0.52 - kick * 0.22 + blink * 0.025);
    germ.rotation = Math.sin(time * 3) * 0.17 + kick * 0.22 + last * 6.28;
    germ.position.set(
      115 + 8 * kick + high * 57,
      6 + kick * 27 - high * 14 - blink * 2,
    );
    this.squirt(t - PUMP);
  }

  /** @hot */
  private squirt(age: number) {
    if (age < 0 || (age >= 0.8 && !this.spraying)) return;
    this.spraying = age < 0.8;
    for (let i = 0; i < this.drips.length; i++) {
      const drop = this.drips[i];
      if (!drop) continue;
      const t = age - 0.016 * i;
      drop.visible = t > 0 && t < 0.64;
      if (!drop.visible) continue;
      const speed = 185 + 32 * (i % 5);
      const rise = 120 + 47 * (i % 3);
      drop.rotation = Math.atan2(-rise + 1210 * t, -speed) - 1.57;
      drop.position.set(88 - speed * t, 44 - rise * t + 605 * t * t);
      drop.scale.set(0.27 - t * 0.29);
    }
  }
}

/** In this ward 'keep three feet' means exactly what it says. The whole act lives on the existing safety post. */
export class FeverWard {
  private readonly board = new Container({ label: 'covid ward' });
  private readonly feet: Sole[];
  private readonly notice: Sprite;
  private readonly pump: Dispenser;
  private readonly site: SafetySign;
  private readonly art: FuryArt;
  private scarf?: FaceCover;
  private count = 0;
  private full = -10;
  private heard = false;

  constructor(art: FuryArt, site: SafetySign) {
    this.site = site;
    this.art = art;
    this.board.y = -290;
    site.notice(this.board);
    this.notice = stuntProp(art, 'spacing', this.board, 8, 164, '3 feet');
    this.notice.y = 51;
    this.pump = new Dispenser(art, this.board);
    this.feet = [0, 1, 2].map((i) => new Sole(art, this.board, i));
  }

  /** A clean double kick can hang two trophies in a single tick. */
  measure(
    ev: Extract<FuryEvent, { type: 'kick' }>,
    time: number,
    world: Container,
  ) {
    if (time < this.full + 3.6) return;
    if (this.count === 3) this.count = 0;
    const sole = this.feet[this.count];
    if (!sole) return;
    sole.book(time, ev, world, this.board);
    if (++this.count === 3) {
      this.full = time;
      this.heard = false;
    }
  }

  /** The pump's final release makes exactly one sound even if a frame skips over contact. */
  frame(pony: Container, s: FuryState, time: number) {
    this.scarf ??= wearMask(this.art, pony, 'buttercup');
    this.scarf?.breathe(time, time - s.pony.lastKick.at, 0.4);
    const t = this.count === 3 ? time - this.full : -1;
    const snap = Math.abs(t - LAND);
    this.notice.rotation =
      snap < 0.27 ? Math.sin((t - LAND) * 22) * (1 - snap / 0.27) * 0.077 : 0;
    for (let i = 0; i < this.count; i++) this.feet[i]?.pose(time, t);
    this.pump.frame(time, t);
    if (this.heard || t < PUMP) return false;
    this.heard = true;
    return true;
  }

  /** Restore the original post and the same forelock before the next level arrives. */
  dispose() {
    this.board.destroy({ children: true });
    this.site.notice(null);
    this.scarf?.destroy();
  }
}
