import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { STEP } from '../../sim/tuning';
import { commandShow } from '../../sim/types/command';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { ContactGrid } from './contact';
import { stuntProp } from '../gear/acts';
import { CoalBody } from './coal-fracture';
import { BarbecueBoar } from './coal-pig';

const opening = commandShow('LRXLL.RX').strikes[0];
if (!opening) throw new Error('The barbecue needs an ignition tick');
const IGNITE = opening.tick * STEP;
const CURTAIN = IGNITE + 1.75;
const CAPACITY = 16;
const VOLUNTEERS = 8;
const CHEF_Y = 0.405;

class Backdraft {
  private readonly jet;
  private readonly skull;
  private readonly tongues;
  private readonly sparks;
  private readonly side: Side;

  constructor(art: FuryArt, layer: Container, side: Side) {
    this.side = side;
    this.tongues = Array.from({ length: 5 }, () =>
      stuntProp(art, 'rotisserie', layer, 3, 145, 'backdraft'),
    );
    this.sparks = Array.from({ length: 7 }, () =>
      stuntProp(art, 'bunker', layer, 3, 16, 'flying ember'),
    );
    this.jet = stuntProp(art, 'napalm', layer, 10, 147, 'double exhaust');
    this.jet.anchor.set(0.91, 0.47);
    this.skull = stuntProp(art, 'napalm', layer, 11, 152, 'fire devil');
    this.skull.anchor.set(0.5, 0.57);
    for (const tongue of this.tongues) tongue.anchor.set(0.5, 0.94);
    for (const spark of this.sparks) spark.tint = 0xff9b3e;
  }

  /** The two jets loop around the cast. Their tips reach the flanks together. @hot */
  private jetStream(
    t: number,
    width: number,
    height: number,
    unit: number,
    opening: Side,
  ) {
    const side = this.side;
    const u = ease.linear(1 + t / 0.69);
    const bend = Math.PI * 0.5 * u;
    const muzzle = side === opening ? 87 : 106;
    const travel = Math.max(0, 0.393 * width - unit * muzzle);
    const dx = travel * Math.sin(bend);
    const dy = (1 - Math.cos(bend)) * height * (0.7 - CHEF_Y);
    this.jet.visible = t > -0.69 && t < 0.06;
    if (this.jet.visible) {
      const size = ease.outCubic(u * 4) * (1 - ease.smoothstep(t / 0.06));
      this.jet.position.set(
        width * 0.5 + side * (unit * muzzle + dx),
        height * CHEF_Y + dy,
      );
      this.jet.rotation = side * bend;
      this.jet.setSize(
        Math.min(241 * unit, 0.28 * width) * size,
        128 * unit * size,
      );
      this.jet.scale.x = side * Math.abs(this.jet.scale.x);
    }
    this.skull.visible = t > -0.19 && t < 0.54;
    if (!this.skull.visible) return;
    const turn = ease.smoothstep((t + 0.19) / 0.32);
    const lift = ease.smoothstep((t - 0.16) / 0.38);
    const punch = ease.outCubic((t + 0.19) / 0.21) * (1 - 0.35 * lift);
    this.skull.position.set(
      width * (0.5 + side * (0.39 - 0.17 * turn)),
      height * (0.54 + 0.07 * turn - 0.24 * lift),
    );
    this.skull.rotation = side * (0.81 - 1.08 * turn + 0.27 * lift);
    this.skull.setSize(
      Math.min(171 * unit, width * 0.253) * punch,
      Math.min(unit * 263, 0.47 * height) * punch,
    );
    this.skull.alpha = 1 - lift;
  }

  /** Jagged tongues peel up both edges, leaving the centre lane open. @hot */
  private fire(t: number, width: number, height: number, unit: number) {
    for (let i = 0; i < this.tongues.length; i++) {
      const flame = this.tongues[i];
      if (!flame) continue;
      const age = t + 0.094 - i * 0.026;
      flame.visible = age > 0 && age < 0.65;
      if (!flame.visible) continue;
      const rise = ease.outCubic(age / 0.18);
      const cool = ease.smoothstep((age - 0.2) / 0.45);
      const swell = rise * (1 - 0.75 * cool);
      const x = 0.441 - 0.079 * i;
      const top = Math.min(height * (0.61 - 0.078 * i), unit * (371 - 38 * i));
      flame.position.set(
        width * (0.5 + this.side * x),
        height * (0.85 - 0.07 * cool),
      );
      flame.rotation =
        this.side * (0.02 - 0.12 * cool + 0.066 * Math.sin(age * 13 + i));
      flame.setSize(Math.min(139 * unit, 0.167 * width) * rise, top * swell);
      flame.scale.x = -this.side * Math.abs(flame.scale.x);
      flame.alpha = 1 - cool;
    }
  }

  /** Hot fragments leave the flame but never fly through the controls. @hot */
  private spray(t: number, width: number, height: number, unit: number) {
    for (let i = 0; i < this.sparks.length; i++) {
      const spark = this.sparks[i];
      if (!spark) continue;
      const u = (t - 0.018 * i) / (0.53 + 0.06 * (i % 4));
      spark.visible = u >= 0 && u < 1;
      if (!spark.visible) continue;
      const x = 0.428 - 0.041 * i - 0.143 * u;
      const hop = 4 * u * (1 - u);
      const y = 0.73 - (0.26 + 0.089 * (i % 4)) * hop - 0.19 * u;
      spark.position.set(width * (0.5 + this.side * x), height * y);
      spark.rotation = i + this.side * 8 * u;
      spark.setSize(unit * (12 + 6 * (i % 3)));
      spark.alpha = 1 - ease.smoothstep(3 * u - 2);
    }
  }

  /** Both flanks use the same ignition tick. @hot */
  draw(t: number, width: number, height: number, unit: number, opening: Side) {
    this.jetStream(t, width, height, unit, opening);
    this.fire(t, width, height, unit);
    this.spray(t, width, height, unit);
  }
}

/** Last Barbecue. One bounded cast serves both a real strike and the illustrated practice stage. */
export class CoalShow {
  readonly view = new Container({ label: 'last barbecue', visible: false });
  private readonly pig;
  private readonly left;
  private readonly right;
  private readonly seats;
  private readonly menu;
  private side: Side = 1;
  private count = 0;
  private practice = false;

  constructor(art: FuryArt) {
    this.left = new Backdraft(art, this.view, -1);
    this.right = new Backdraft(art, this.view, 1);
    this.seats = Array.from({ length: CAPACITY }, (_, i) =>
      this.view.addChild(new CoalBody(art, i)),
    );
    this.menu = [
      art.cutout('rotisserie', 1),
      art.cutout('napalm', 4),
      art.cutout('rotisserie', 9),
      art.cutout('napalm', 5),
    ];
    this.pig = new BarbecueBoar(art);
    this.view.addChild(this.pig.view);
  }

  /** A genuine miss keeps the cook's punishment but never invents a combat target. */
  start(side: Side, practice = false) {
    this.stop();
    this.side = side;
    this.practice = practice;
    this.view.visible = true;
    if (practice)
      for (let i = 0; i < VOLUNTEERS; i++)
        this.seats[i]?.place(0, 0, 0, this.menu[(i * 3) % 4]);
  }

  /** Record a real impact in playable-box pixels before the original cast is released. */
  hit(x: number, y: number, tall: number, texture: Texture | undefined) {
    if (!this.view.visible || this.count >= CAPACITY) return false;
    if (this.practice) {
      this.practice = false;
      for (const seat of this.seats) seat.clear();
    }
    this.seats[this.count++]?.place(x, y, tall, texture);
    return true;
  }

  /** Volunteers occupy a staggered gallery, never the cook's runway. @hot */
  private rehearsal(t: number, width: number, height: number, unit: number) {
    const arrive = ease.outCubic((t + IGNITE) / 0.48);
    for (let i = 0; i < VOLUNTEERS; i++) {
      const seat = this.seats[i];
      if (!seat) continue;
      const side = (i % 2 === 0 ? -1 : 1) * this.side;
      const row = Math.floor(i / 2);
      const flinch =
        t < 0
          ? (1 - ease.smoothstep((t + 0.4) / 0.4)) * Math.sin(t * 7 + i) * 5
          : 0;
      const x =
        width * (0.5 + side * (0.41 - 0.103 * row + 0.32 * (1 - arrive)));
      const y = height * (row % 2 === 0 ? 0.74 : 0.82) + flinch * unit;
      seat.perform(
        x,
        y,
        Math.min(width * 0.16, (92 + 9 * row) * unit),
        t,
        height,
      );
      seat.scale.x = -this.side * Math.abs(seat.scale.x);
    }
  }

  /** Interrupt the barbecue without discarding its cast or borrowing portraits into the next take. */
  stop() {
    for (const seat of this.seats) seat.clear();
    this.count = 0;
    this.view.visible = false;
  }

  /** The cover can end before the glowing remains fall. The caller owns all elapsed time. @hot */
  draw(
    age: number,
    width: number,
    height: number,
    grid?: ContactGrid,
  ): boolean {
    if (!this.view.visible) return false;
    if (age >= CURTAIN) {
      this.stop();
      return false;
    }
    if (width <= 0 || height <= 0) return true;
    const t = age - IGNITE;
    const unit = Math.min(width / 505, height / 482);
    this.left.draw(t, width, height, unit, this.side);
    this.right.draw(t, width, height, unit, this.side);
    this.pig.view.position.set(width * 0.5, height * CHEF_Y);
    this.pig.view.scale.set(unit * this.side, unit);
    this.pig.pose(ease.linear(age / IGNITE), t);
    if (this.practice) this.rehearsal(t, width, height, unit);
    else if (t >= 0)
      for (let i = 0; i < this.count; i++)
        this.seats[i]?.contact(width, height, t, grid);
    return true;
  }

  /** The loader keeps the pictures. Each fracture owns and releases only its geometry. */
  dispose() {
    if (!this.view.destroyed)
      this.view.destroy({ children: true, context: true });
  }
}
