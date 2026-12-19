import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { STEP } from '../sim/tuning';
import type { FuryState, Side } from '../sim/types/types';
import { Acts } from './gear/acts';
import { LEG_SIZE } from './pony/pivots';

function easeOut(k: number) {
  return 1 - (1 - k) * (1 - k) * (1 - k);
}

/** Five arms of wind winding out from the pony, flat along the ground. */
function drawWhirl(wind: Graphics, k: number) {
  wind.clear();
  const reach = 400 * easeOut(Math.min(1, k * 1.6));
  for (let arm = 0; arm < 5; arm += 1) {
    const start = k * 15 + (arm * Math.PI * 2) / 5;
    wind.moveTo(0, -60);
    for (let i = 1; i <= 12; i += 1) {
      const r = (reach * i) / 12;
      const a = start + i * 0.32;
      wind.lineTo(Math.cos(a) * r, -60 + Math.sin(a) * r * 0.3 - i * 7);
    }
    wind.stroke({
      color: arm % 2 === 0 ? 0xfff2a8 : 0xffffff,
      width: 3 + (1 - k) * 11,
      alpha: (1 - k) * 0.85,
    });
  }
}

/** Short set pieces for the finishers: legs the size of buses and a whirlwind. */
export class Stunts {
  readonly view = new Container();
  private readonly acts = new Acts(this.view);
  private readonly texture: Texture;
  private curtain = 0;
  private step?: number;

  constructor(leg: Texture) {
    this.texture = leg;
  }

  private leg(length: number) {
    const sprite = new Sprite(this.texture);
    sprite.anchor.set(0.5, LEG_SIZE.anchorY);
    sprite.height = length;
    sprite.width = length * (LEG_SIZE.width / LEG_SIZE.height) * 1.15;
    return sprite;
  }

  /** One enormous leg jabs three times down a lane `reach` units long. */
  jackhammer(side: Side, reach: number) {
    const leg = this.leg(reach * 0.8);
    leg.rotation = (-side * Math.PI) / 2;
    this.acts.play(0.55, leg, (k) => {
      const jab = Math.abs(Math.sin(k * Math.PI * 3));
      leg.position.set(side * reach * (jab * 0.75 - 0.55), -62);
      leg.alpha = Math.min(1, (1 - k) * 5);
    });
  }

  /** Two legs slash past each other like the blades of a pair of shears. */
  scissor() {
    for (const side of [-1, 1] as const) {
      const leg = this.leg(300);
      leg.position.set(0, -70);
      this.acts.play(0.4, leg, (k) => {
        const swing = easeOut(k) * 1.15;
        const lift = side === -1 ? 0.9 - swing : swing - 0.25;
        leg.rotation = -side * (Math.PI / 2 + lift);
        leg.alpha = Math.min(1, (1 - k) * 4);
      });
    }
  }

  /** A whirlwind winds out from the pony. */
  nado() {
    const wind = new Graphics();
    this.acts.play(0.8, wind, (k) => drawWhirl(wind, k));
  }

  /** Lift the outgoing company together. A new Riverdance still gets its full run. */
  liftChorus(tick: number) {
    this.advanceTo(tick - 1);
    this.curtain++;
  }

  /** A chorus line of legs stamps its way down both lanes. */
  riverdance(reach: number) {
    const curtain = this.curtain;
    let danced = 0;
    for (let index = 0; index < 8; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const x = side * reach * (0.22 + Math.floor(index / 2) * 0.23);
      const leg = this.leg(250);
      const delay = index * 0.08;
      this.acts.play(1.5, leg, (k) => {
        const age = k * 1.5;
        if (curtain === this.curtain) danced = age;
        const lift = Math.min(1, (age - danced) / 0.22);
        const since = danced - delay;
        const fall = Math.max(0, Math.min(1, since / 0.14));
        const stamp = fall >= 1 ? Math.abs(Math.sin(since * 15)) * 70 : 0;
        leg.position.set(x, -900 + fall * 675 - stamp - 900 * lift * lift);
        leg.alpha = Math.min(1, (1 - k) * 6);
      });
    }
  }

  /** Live tricks follow their earning taps even when the frame is longer than the physics cap. */
  advanceTo(tick: number) {
    const elapsed = tick - (this.step ?? tick);
    this.step = tick;
    if (elapsed > 0) this.acts.update(elapsed * STEP);
  }

  /** Keep the first contact frame, then catch up to the judges if physics caps a long frame. */
  update(dt: number, curtain = dt, s?: FuryState) {
    if (s && s.phase !== 'clear' && s.phase !== 'dead')
      return this.advanceTo(s.step);
    this.step = undefined;
    this.acts.update(Math.max(dt, curtain));
  }

  /** Strikes the set between levels. */
  clear() {
    this.step = undefined;
    this.acts.clear();
  }
}
