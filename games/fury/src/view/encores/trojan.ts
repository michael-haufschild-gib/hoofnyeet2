import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { Encore } from './duet';

const CHARGE = 0.72;
const START = 0.15;

class Legionary {
  private readonly rank: number;
  private readonly phase: number;
  private readonly rider = new Container({ label: 'legionary' });
  private readonly jaw = new Container({ label: 'visor' });
  private readonly grin: Sprite;
  private readonly yell: Sprite;
  private readonly sword: Sprite;
  private readonly shield: Sprite;
  private readonly legs: Sprite[] = [];
  private readonly tuft: Sprite;

  constructor(art: FuryArt, layer: Container, rank: number, side: Side) {
    this.rank = rank;
    this.phase = rank * 1.9 + side;
    this.tuft = stuntProp(art, 'trojan', layer, 11, 63, 'pursuit');
    layer.addChild(this.rider);
    for (let i = 0; i < 4; i++) {
      const leg = stuntProp(art, 'trojan', this.rider, 7, 23, 'sandal');
      leg.anchor.set(0.5, 0.12);
      leg.position.set(i < 2 ? -11 : 10, i % 2 ? 6 : 4);
      if (i % 2 === 0) leg.tint = 0xb9858b;
      this.legs.push(leg);
    }
    const torso = stuntProp(art, 'trojan', this.rider, 4, 57, 'tunicked arse');
    torso.x = -8;
    this.rider.addChild(this.jaw);
    this.grin = stuntProp(art, 'trojan', this.jaw, 6, 51, 'glee');
    this.yell = stuntProp(art, 'trojan', this.jaw, 5, 51, 'war cry');
    this.sword = stuntProp(art, 'trojan', this.rider, 9, 53, 'gladius');
    this.sword.anchor.set(0.42, 0.76);
    this.sword.y = 10;
    this.shield = stuntProp(art, 'trojan', this.rider, 8, 32, 'buckler');
  }

  /** One heel pair kicks out on a lunge. The other knee stays under the shield. @hot */
  private gallop(t: number, power: number, leap: number) {
    const stride = Math.cos(t * 43 + this.phase);
    for (let i = 0; i < this.legs.length; i++) {
      const foot = this.legs[i];
      if (!foot) continue;
      const gait = i === 1 || i === 2 ? -1 : 1;
      const side = i < 2 ? 1 : -1;
      foot.rotation =
        gait * 0.78 * stride + side * (0.34 + 0.69 * leap + 0.28 * power);
    }
    this.grin.visible = power < 0.58;
    this.yell.visible = !this.grin.visible;
    this.jaw.position.set(13 + 5 * power, -15 + 2 * stride);
    this.jaw.rotation = -0.21 * stride - 0.24 * power;
    this.sword.rotation = 0.19 + 1.06 * power;
    this.sword.x = 24 + 4 * power;
    this.shield.position.set(-7 + 3 * stride, 9 - 5 * power);
    this.shield.rotation = -0.28 * stride;
  }

  /** The open hatch is the launch point even as its wheels come off. @hot */
  pose(
    t: number,
    x: number,
    rise: number,
    tap: number,
    door: number,
    height: number,
  ) {
    const rank = this.rank;
    const age = t - START - rank * 0.118;
    this.rider.visible = age >= 0;
    this.tuft.visible = age >= 0.2 && rank !== 1;
    if (age < 0) return;
    const entry = ease.linear(age / 0.22);
    const leap = 4 * entry * (1 - entry);
    const out = ease.linear((t - CHARGE - rank * 0.034) / 0.224);
    const high = rank === 1;
    const rear = rank === 0 ? 49 : high ? 24 : 113;
    const run = door + (x - rear - door) * entry;
    const bounce = Math.abs(Math.sin(age * 24 + this.phase));
    // Banked lanes bunch the horses together. The second one rebounds off the wooden helmet.
    const vault =
      61 *
      (1 - ease.smoothstep((x - 204) / 57)) *
      ease.smoothstep((t - 0.31) / 0.13);
    const perch = high ? 91 + vault + 12 * bounce : 26;
    const y = height + (-rise - perch - height) * entry;
    const arc = out * (1 - out) * 4;
    const power = Math.max(
      tap,
      ease.smoothstep(0.5 + 0.5 * Math.sin(age * 28 + this.phase)),
    );
    this.rider.position.set(
      run + out * (high ? 18 : 99),
      y - 43 * leap - 8 * bounce - arc * (high ? 88 - vault : 102),
    );
    this.rider.rotation =
      0.24 * power - 0.19 * leap - 0.1 + out * (rank === 0 ? 6.9 : -5.8);
    this.rider.scale.set(
      (0.26 + 0.86 * ease.outCubic(age / 0.114)) * (1 - 0.12 * rank),
    );
    this.rider.alpha = 1 - ease.inCubic((t - 0.88) / 0.12);
    this.gallop(age, power, leap);
    if (!this.tuft.visible) return;
    this.tuft.position.set(run - 32, -rise - 10);
    this.tuft.rotation = -0.25 + 0.11 * bounce;
    this.tuft.setSize(60 + 19 * bounce, 31 + 19 * power);
    this.tuft.alpha = 0.8 * (1 - out);
  }
}

class Siege {
  private readonly side: Side;
  private readonly chariot = new Container({ label: 'gift horse' });
  private readonly gate: Sprite;
  private readonly head: Sprite;
  private readonly wheel: Sprite;
  private readonly spare: Sprite;
  private readonly ball: Sprite;
  private readonly riders: Legionary[] = [];

  constructor(art: FuryArt, layer: Container, side: Side) {
    this.side = side;
    layer.addChild(this.chariot);
    this.head = stuntProp(art, 'trojan', this.chariot, 1, 126, 'ram');
    this.head.anchor.set(0.36, 0.86);
    this.head.position.set(37, -92);
    stuntProp(art, 'trojan', this.chariot, 0, 154, 'barrel').position.set(
      0,
      -72,
    );
    this.gate = stuntProp(art, 'trojan', this.chariot, 2, 65, 'drawbridge');
    this.gate.anchor.set(0.95, 0.5);
    this.gate.position.set(25, -71);
    this.wheel = stuntProp(art, 'trojan', this.chariot, 3, 53, 'front axle');
    this.spare = stuntProp(art, 'trojan', this.chariot, 3, 53, 'back axle');
    this.spare.position.set(-42, -25);
    this.ball = stuntProp(art, 'trojan', layer, 10, 88, 'cannonball');
    this.ball.anchor.set(0.31, 0.59);
    this.ball.scale.x *= -1;
    for (let i = 0; i < 3; i++)
      this.riders.push(new Legionary(art, layer, i, side));
  }

  /** An explosive discharge bucks the carriage, throws its wheel and pitches the ramp into the stands. @hot */
  private rout(t: number, tap: number) {
    const run = ease.linear((t - 0.54) / 0.32);
    const toss = run * (1 - run) * 4;
    const hop = 0.5 + 0.5 * Math.sin(t * 57 + this.side);
    const throwGate = ease.linear((t - 0.49) / 0.36);
    const open = ease.smoothstep((t - 0.083) / 0.113);
    this.head.rotation = -0.19 + 0.19 * hop + 0.39 * tap - 0.42 * toss;
    this.gate.scale.x = (65 / this.gate.texture.width) * (1 - 1.94 * open);
    this.gate.position.set(
      25 - 135 * throwGate,
      -71 - 405 * throwGate * (1 - throwGate),
    );
    this.gate.rotation = -0.23 * open + throwGate * 8;
    this.gate.alpha = 1 - ease.inCubic(throwGate);
    this.spare.rotation = 14 * t;
    this.wheel.rotation = 14 * t + run * 14;
    this.wheel.position.set(43 + 194 * run, -25 - 191 * toss);
    this.wheel.alpha = 1 - ease.inCubic(run);
    this.chariot.rotation = -0.06 * hop + 0.67 * run;
    this.chariot.alpha = 1 - ease.smoothstep((t - 0.58) / 0.26);
  }

  /** The ball ploughs the strike line until the last legionary vaults over it. @hot */
  pose(t: number, x: number, rise: number, tap: number) {
    const launch = ease.outBack(t / 0.133);
    const recoil = Math.max(
      0,
      Math.sin(Math.PI * ease.linear((t - 0.09) / 0.19)),
    );
    const size = 0.43 + 0.52 * launch;
    const carriage = Math.min(124, x - 32) - recoil * 11;
    const ground = -rise * 0.68 - 16 * recoil;
    this.chariot.position.set(carriage, ground);
    this.chariot.scale.set(size);
    this.rout(t, tap);
    for (let i = 0; i < this.riders.length; i++)
      this.riders[i]?.pose(t, x, rise, tap, carriage, ground - 71 * size);
    const hop = Math.abs(Math.sin(21 * t));
    const pass =
      ease.smoothstep((t - 0.24) / 0.14) -
      ease.smoothstep((t - CHARGE) / 0.095);
    const sizeBall = 78 - 30 * pass;
    this.ball.position.set(x - 6, -rise - 21 - 9 * hop);
    this.ball.rotation = 0.19 * hop - 0.26 * tap;
    this.ball.setSize(sizeBall + 25 * tap, sizeBall - 8 * tap);
    this.ball.alpha = 1 - ease.inCubic((t - 0.91) / 0.09);
  }
}

/** The siege engines shed their wheels as a sword-waving legion comes out of each belly. */
export class Trojans extends Encore {
  constructor(decor: Container, art: FuryArt) {
    super(decor, art, 'trojan', Siege);
  }
}
