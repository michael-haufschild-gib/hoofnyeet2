import { Container, Graphics, type PointData, type Sprite } from 'pixi.js';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import type { Dressed, Pin } from './pins';

// Paint back to front, while reserving the outside seats for the coil
// and the horn. The rising wing and bridal veil both cross the withers.
const SEATS = [
  { size: 39, seats: [[0, -42, -36]] },
  {
    size: 39,
    seats: [
      [0, -59, -34],
      [1, -27, -35],
    ],
  },
  {
    size: 34,
    seats: [
      [0, -54, -61],
      [1, -60, -32],
      [2, -28, -32],
    ],
  },
  {
    size: 29,
    seats: [
      [0, -61, -53],
      [2, -33, -53],
      [1, -62, -29],
      [3, -32, -28],
    ],
  },
  {
    size: 29,
    seats: [
      [0, -59, -74],
      [1, -61, -50],
      [3, -35, -51],
      [2, -62, -29],
      [4, -32, -28],
    ],
  },
  {
    size: 29,
    seats: [
      [0, -65, -75],
      [3, -40, -74],
      [1, -61, -50],
      [4, -35, -51],
      [2, -62, -29],
      [5, -32, -28],
    ],
  },
] as const;

function brace(tack: Container, y: number) {
  const rail = new Graphics();
  const context = rail.context;
  rail.once('destroyed', () => context.destroy());
  rail.label = 'carriage';
  for (const [width, color] of [
    [10, 0x340e1b],
    [6, 0xad551d],
    [2, 0xffca4d],
  ] as const) {
    rail
      .moveTo(-17, -24)
      .lineTo(-62, -32)
      .lineTo(-62, y)
      .lineTo(-38, y)
      .lineTo(-33, -33)
      .stroke({ width, color, join: 'round', cap: 'round' });
  }
  tack.addChild(rail);
}

function mount(tack: Container, weapons: Pin[], art: FuryArt) {
  const n = weapons.length;
  const layout = SEATS[n - 1];
  if (!layout) return;
  const { size, seats } = layout;
  if (n > 2) brace(tack, seats[0][2]);
  const saddle = stuntProp(art, 'sidecar', tack, 3, 61, 'saddle');
  saddle.position.set(-34, -34);
  saddle.setSize(n === 1 ? 51 : 72, 32);
  for (const [seat, x, y] of seats) {
    const pin = weapons[seat];
    if (pin) buckle(tack, pin, x, y, size);
  }
}

function buckle(tack: Container, pin: Pin, x: number, y: number, size: number) {
  const plate = pin.fit(tack, x, y, size, 0.5, 0.84);
  if (pin.id === 'cod' || pin.id === 'honk') plate.scale.x *= -1;
}

/** The machine rack pitches with the rear of the saddle. The can vents behind the tail. */
export class Ordnance {
  private readonly worn: Dressed;
  readonly rack = new Container({ label: 'broadside' });
  readonly nozzle: Sprite | undefined;
  private readonly fuel: Sprite | undefined;
  private readonly outlet?: PointData;
  private readonly pilot: Sprite | undefined;
  private readonly riders: Pin[];

  constructor(
    w: Dressed,
    art: FuryArt,
    torso: Container,
    vent: readonly [number, number],
  ) {
    this.worn = w;
    this.riders = [w.coil, w.honk, w.cod, w.fridge, w.frog, w.sheepish].filter(
      (piece) => piece !== undefined,
    );
    if (this.riders.length) {
      torso.addChild(this.rack);
      mount(this.rack, this.riders, art);
    }
    w.rocket?.fit(torso, -43, -21, 37, 0.5, 0.61);
    if (w.beans) {
      const y = w.rocket ? -1 : -12;
      const base = w.beans.fit(torso, -47, y, 39, 0.5, 0.57);
      base.rotation = -0.21;
      this.nozzle = w.beans.joint(1, 28, 'muzzle');
      this.fuel = w.beans.joint(2, 42, 'jet');
      // The hot end sits in the same bore as the gas discharge.
      this.fuel.anchor.set(0.065, 0.5);
      const { width, height } = this.nozzle.texture.orig;
      this.outlet = {
        x: (vent[0] / 144 - this.nozzle.anchor.x) * width,
        y: (vent[1] / 144 - this.nozzle.anchor.y) * height,
      };
      w.beans.view.setChildIndex(this.nozzle, 0);
    }
    if (w.sheepish) {
      this.pilot = w.sheepish.joint(8, 17, 'pilot');
      w.sheepish.view.setChildIndex(this.pilot, 0);
    }
  }

  private jet(time: number, kick: number) {
    const { beans } = this.worn;
    const fuel = this.fuel;
    const muzzle = this.nozzle;
    if (!beans || !fuel || !muzzle) return;
    const recoil = beans.force;
    const rattle = Math.sin(beans.age * 69) * recoil;
    beans.view.rotation = -0.11 + kick * 0.27 + rattle * 0.39;
    beans.part.x = recoil * 4;
    beans.part.y = -rattle * 3;
    muzzle.position.set(-15 + recoil * 9, 2);
    muzzle.rotation = 0.095 + kick * 0.11;
    fuel.visible = beans.age >= 0 && beans.age < 0.32;
    if (!fuel.visible || !this.outlet) return;
    const t = beans.age / 0.32;
    const burn = Math.sin(t * Math.PI) * (0.9 + 0.1 * Math.sin(time * 73));
    muzzle.updateLocalTransform();
    muzzle.localTransform.apply(this.outlet, fuel.position);
    fuel.rotation = muzzle.rotation;
    // Grow from the vent without stretching the first frame into a line.
    const { width, height } = fuel.texture.orig;
    fuel.scale.set((-46 * burn) / width, (34 * burn) / height);
  }

  private barrel(time: number, kick: number) {
    const { sheepish, rocket } = this.worn;
    if (rocket) {
      rocket.view.rotation = -0.77 + kick * 0.12 + rocket.force * 0.32;
      rocket.part.x = rocket.force * -3;
    }
    if (sheepish && this.pilot) {
      const force = sheepish.force;
      const h = sheepish.part.height;
      this.pilot.position.set(
        h * 0.1,
        h * (-0.74 + 0.19 * force) + Math.sin(time * 7) * 1.8,
      );
      this.pilot.rotation = Math.sin(time * 4.4) * 0.22 + 0.58 * force;
      sheepish.part.rotation = -0.09 + 0.29 * force;
      sheepish.part.x = force * 7;
    }
  }

  /** Coil and spring glove attack on different axes. The goose pecks down as the fridge jumps up. @hot */
  pose(time: number, kick: number, load: number) {
    this.jet(time, kick);
    this.barrel(time, kick);
    this.rack.rotation = 0.065 * kick - 0.084 * load;
    this.rack.y = load * 3;
    for (let i = 0; i < this.riders.length; i++) {
      const pin = this.riders[i];
      if (!pin) continue;
      const r = pin.force;
      const wobble = Math.sin(time * 6.7 + i * 1.9);
      pin.view.rotation = 0.067 * wobble + kick * 0.18;
      pin.view.scale.set(1 + r * 0.32, 1 - kick * 0.17 + r * 0.18);
      switch (pin.id) {
        case 'coil':
          pin.view.scale.y += 0.09 * wobble + r * 0.8;
          break;
        case 'cod':
          pin.part.x = -r * 12;
          pin.view.scale.x += r * 0.55;
          break;
        case 'honk':
          pin.view.rotation -= r * 1.31 + 0.14 * wobble;
          break;
        case 'fridge':
          pin.part.y = -r * 14;
          pin.part.rotation = 0.32 * r;
          break;
        case 'frog':
          pin.part.y = -r * 17 - 5 * Math.max(0, wobble);
          pin.view.scale.y += 0.13 * wobble;
      }
    }
  }
}
