import { Container, type Sprite } from 'pixi.js';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { FITTINGS } from './packing';
import type { Dressed, Pin } from './pins';

/** Extra levels are physical spare rounds, tucked behind the pilot or the main tank. */
function arm(pin: Pin, size: number) {
  const mount = pin.view;
  for (let i = 1; i < pin.copies; i++) {
    const cell = pin.id === 'sheepish' ? 8 : FITTINGS[pin.id][1];
    const round = pin.joint(cell, size * 0.57, 'round');
    round.position.set(
      (i === 1 ? -1 : 1) * size * 0.27,
      -size * (pin.id === 'beans' ? 0.32 : 0.64),
    );
    round.rotation = i === 1 ? -0.47 : 0.47;
    mount.setChildIndex(round, 0);
  }
}

function seat(pin: Pin, tack: Container, x: number, y: number, size: number) {
  const plate = pin.fit(tack, x, y, size, 0.5, 0.84);
  if (pin.id === 'cod' || pin.id === 'honk') plate.scale.x *= -1;
  arm(pin, size);
}

function mount(tack: Container, weapons: Pin[], art: FuryArt) {
  const n = weapons.length;
  if (n === 0) return;
  const saddle = stuntProp(art, 'sidecar', tack, 3, 61, 'saddle');
  saddle.position.set(-20, -27);
  saddle.setSize(n < 2 ? 46 : 72, 44);
  const seats = Math.min(3, 1 + Math.floor(n / 2));
  const pitch = seats === 3 ? 23 : 31;
  const size = pitch * 1.26;
  const rows = Math.ceil(n / seats);
  for (let i = n - 1; i >= 0; i--) {
    const pin = weapons[i];
    if (!pin) continue;
    const row = Math.floor(i / seats);
    const span = Math.min(seats, n - row * seats);
    const x = -23 + ((i % seats) - (span - 1) / 2) * pitch - row * 4;
    const y = -31 - row * 23 + (rows > 1 ? 3 : 0);
    seat(pin, tack, x, y, size);
  }
}

/** The machine rack pitches with the rear of the saddle. The can vents behind the tail. */
export class Ordnance {
  private readonly worn: Dressed;
  private readonly rack = new Container({ label: 'broadside' });
  private readonly nozzle: Sprite | undefined;
  private readonly fuel: Sprite | undefined;
  private readonly pilot: Sprite | undefined;
  private readonly riders: Pin[];

  constructor(w: Dressed, list: Pin[], art: FuryArt, torso: Container) {
    this.worn = w;
    this.riders = list.filter(
      (pin) =>
        pin.page === 'sidecar' && pin.id !== 'beans' && pin.id !== 'rocket',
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
      this.fuel.anchor.set(0.98, 0.5);
      w.beans.view.setChildIndex(this.nozzle, 0);
      arm(w.beans, 39);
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
    if (!fuel.visible) return;
    const t = beans.age / 0.32;
    const burn = Math.sin(t * Math.PI) * (0.9 + 0.1 * Math.sin(time * 73));
    fuel.position.set(muzzle.x - 10, 0);
    fuel.rotation = muzzle.rotation;
    fuel.setSize(12 + 34 * burn, 34 * burn);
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
  pose(time: number, kick: number) {
    this.jet(time, kick);
    this.barrel(time, kick);
    this.rack.rotation = 0.065 * kick;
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
