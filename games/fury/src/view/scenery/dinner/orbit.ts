import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { dinnerJoint } from './pieces';

const TURN = 0.16;
const RATE = 2.55;
const WIDTH = 196;
const RISE = 80;

/** A punctured helmet pulls three morsels into its wake. The saucer sucks them back at the bell. */
export class MilkOrbit {
  private readonly pilot = new Container({ label: 'milk orbit' });
  private readonly cow: Sprite;
  private readonly calm;
  private readonly gasp;
  private readonly jet: Sprite;
  private readonly leak: Sprite;
  private readonly cargo;
  private seats = 0;
  private direction: Side = 1;
  private from = 1;
  private changed = 0;
  private phase = 0.74;

  constructor(rig: Container, art: FuryArt) {
    this.cargo = [
      stuntProp(art, 'cheesus', rig, 0, 79, 'orbiting cheese'),
      stuntProp(art, 'cheesus', rig, 8, 74, 'orbiting brain'),
      stuntProp(art, 'cheesus', rig, 3, 86, 'orbiting mouse'),
    ].map((piece) => {
      piece.visible = false;
      return { piece, size: piece.scale.x, released: -1 };
    });
    rig.addChild(this.pilot);
    this.calm = art.cutout('mooncow', 1);
    this.gasp = art.cutout('mooncow', 5);
    this.jet = dinnerJoint(this.pilot, art.cutout('mooncow', 11), 54, 0, 9, 44);
    this.jet.label = 'milk jet';
    this.cow = dinnerJoint(this.pilot, this.calm, 0, 0, 72, 72);
    this.cow.label = 'punctured helmet';
    this.leak = dinnerJoint(
      this.pilot,
      art.cutout('mooncow', 8),
      54,
      0,
      72,
      72,
    );
  }

  private heading(age: number) {
    const turn = ease.linear((age - this.changed) / TURN);
    return this.from + (this.direction - this.from) * turn;
  }

  // Integrate the turn analytically. Two kicks between draws still start at the same pin.
  private angle(age: number) {
    const dt = age - this.changed;
    const brake = Math.min(dt, TURN);
    const drift =
      (this.from - this.direction) * brake * (1 - brake / (2 * TURN));
    return this.phase + RATE * (dt * this.direction + drift);
  }

  /** One serving per connected leg. A repeated downstroke loads the next piece without turning. */
  push(age: number, side: Side) {
    const slot = this.cargo[this.seats];
    if (slot) {
      slot.released = Math.max(0.38 + this.seats * 0.18, age);
      this.seats++;
    }
    if (side === this.direction) return;
    this.phase = this.angle(age);
    this.from = this.heading(age);
    this.changed = age;
    this.direction = side;
  }

  private haul(ship: Sprite, age: number, served: number, angle: number) {
    for (let i = 0; i < this.seats; i++) {
      const slot = this.cargo[i];
      if (!slot) continue;
      const { released, piece, size } = slot;
      const out = ease.smoothstep((age - released) / 0.54);
      const home = ease.inQuad((served - i * 0.19) / 0.68);
      const reach = out * (1 - home);
      piece.visible = reach > 0;
      if (!piece.visible) continue;
      const trail = angle - (i + 1) * 0.86;
      const x = 850 + WIDTH * Math.cos(trail);
      const y = 380 + RISE * Math.sin(trail);
      piece.x = ship.x + (x - ship.x) * reach;
      piece.y = ship.y + (y - ship.y) * reach;
      piece.rotation = trail + home * 3;
      piece.scale.set(size * ease.outQuad(reach));
    }
  }

  private dock(ship: Sprite) {
    this.cow.texture = this.calm;
    this.pilot.rotation = ship.rotation;
    this.pilot.scale.set(0.51);
    for (let i = 0; i < this.seats; i++) {
      const slot = this.cargo[i];
      if (slot) slot.piece.visible = false;
    }
  }

  /** The spout stays on the broken rim while the pilot turns through the thrust. @hot */
  frame(ship: Sprite, age: number, served: number, lift: number) {
    const hatch = 38 * ship.scale.y;
    this.pilot.x = ship.x + hatch * Math.sin(ship.rotation);
    this.pilot.y = ship.y - hatch * Math.cos(ship.rotation);
    this.leak.visible = this.jet.visible = age > 0;
    if (age <= 0) return this.dock(ship);
    this.cow.texture = this.gasp;
    const angle = this.angle(age);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const turn = this.heading(age);
    const launch = ease.smoothstep(age / 0.64);
    this.pilot.x += (850 + WIDTH * cos - this.pilot.x) * launch;
    this.pilot.y += (380 + RISE * sin - this.pilot.y) * launch;
    this.pilot.scale.set(0.51 + 0.31 * ease.outBack(age / 0.3));
    const bank =
      Math.atan2(-RISE * cos, WIDTH * sin) + (1 - turn) * Math.PI * 0.5;
    this.pilot.rotation =
      ship.rotation + (bank - ship.rotation) * ease.smoothstep(age / 0.16);
    const squirt = Math.max(1 - Math.abs(turn), lift);
    this.jet.rotation = -0.34 + 0.1 * Math.sin(age * 15);
    this.jet.scale.set(
      (0.64 + 0.21 * squirt) * ease.outQuad(age / 0.12),
      0.58 + 0.19 * squirt,
    );
    this.leak.scale.set(0.29 + 0.32 * squirt + 0.38 * (1 - launch));
    this.leak.rotation = 2.4 * angle;
    this.haul(ship, age, served, angle);
  }
}
