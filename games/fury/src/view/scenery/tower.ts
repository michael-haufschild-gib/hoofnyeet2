import { Container, Matrix, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { MidwayWreck } from './midway/wreck';
import { clockSlip } from './encore/escapement';
import { ease } from '../../../../../packages/core/src/index';

/** scripts/art/clockwork.mjs, packed around the brass silhouettes. */
const PIECES = {
  stars: [0, 0, 168, 144],
  enamel: [168, 0, 144, 112],
  eaves: [312, 0, 140, 80],
  minute: [168, 112, 92, 84],
  hour: [352, 80, 72, 72],
  minuteShade: [260, 112, 92, 84],
  hourShade: [352, 152, 72, 72],
  hub: [180, 196, 32, 32],
  weight: [280, 196, 28, 28],
  crown: [276, 224, 30, 30],
  rod: [316, 196, 16, 32],
  wheel: [0, 144, 100, 92],
  pinion: [100, 144, 60, 52],
  wheelPin: [316, 228, 28, 24],
  pinionPin: [332, 196, 20, 20],
  nearEye: [100, 196, 40, 40],
  farEye: [140, 196, 40, 40],
  steel: [212, 196, 60, 56],
  cliff: [424, 168, 88, 88],
  drive: [424, 80, 88, 88],
  drivePin: [468, 40, 40, 40],
  chain: [452, 0, 16, 80],
  snow: [352, 224, 72, 32],
  carving: [468, 0, 40, 40],
} as const;

type Piece = keyof typeof PIECES;

const LAP = 12;
const TURN = Math.PI * 2;
const DIAL = new Matrix(0.9, 0.064, 0, 1);
const RIM = new Matrix(0.857, -0.009, -0.009, 1);
const BRASS = new Matrix(1, -0.083, -0.083, 0.86);
const PINION = new Matrix(1, -0.056, -0.056, 0.89);

function part(layer: Container, sheet: Texture, name: Piece, x = 0, y = 0) {
  const [left, top, width, height] = PIECES[name];
  const frame = new Rectangle(left, top, width, height);
  const texture = new Texture({ source: sheet.source, frame });
  const piece = layer.addChild(new Sprite({ label: name, texture, x, y }));
  piece.once('destroyed', () => texture.destroy(false));
  return piece;
}

/** Undo the painted perspective before turning. The rim keeps its tilt, even a quarter-turn later. */
function spindle(
  layer: Container,
  sheet: Texture,
  name: Piece,
  x: number,
  y: number,
  tilt: Matrix,
  pinX: number,
  pinY: number,
) {
  const mount = layer.addChild(new Container());
  mount.setFromMatrix(tilt);
  mount.position.set(x, y);
  const shaft = mount.addChild(new Container({ label: name + '-shaft' }));
  const metal = part(shaft, sheet, name);
  metal.anchor.set(pinX / metal.texture.width, pinY / metal.texture.height);
  metal.setFromMatrix(tilt.clone().invert());
  return shaft;
}

function pendulum(layer: Container, sheet: Texture, shadow: boolean) {
  const arm = layer.addChild(
    new Container({ label: shadow ? 'shadow' : 'pendulum' }),
  );
  arm.position.set(shadow ? 325 : 329, shadow ? 372 : 367);
  const rod = part(arm, sheet, 'rod');
  rod.anchor.set(0.44, 0.06);
  rod.scale.set(0.55, 1.53);
  const balance = spindle(arm, sheet, 'crown', 0, 37, RIM, 15, 15);
  balance.label = shadow ? 'balance-shadow' : 'balance';
  const bob = part(arm, sheet, 'weight', 0, 37);
  bob.anchor.set(0.5);
  bob.scale.set(0.59);
  if (shadow) {
    arm.tint = 0x571041;
    arm.alpha = 0.29;
  }
  return { arm, balance };
}

class Dial {
  readonly view = new Container({ label: 'clock-face' });
  private readonly hour: Container;
  private readonly minute: Container;
  private readonly hourShade: Container;
  private readonly minuteShade: Container;
  private readonly weight: ReturnType<typeof pendulum>;
  private readonly shadow: ReturnType<typeof pendulum>;

  constructor(sheet: Texture) {
    const dial = this.view;
    part(dial, sheet, 'enamel', 266, 296);
    this.shadow = pendulum(dial, sheet, true);
    this.minuteShade = spindle(
      dial,
      sheet,
      'minuteShade',
      325,
      372,
      DIAL,
      11,
      71,
    );
    this.hourShade = spindle(dial, sheet, 'hourShade', 325, 372, DIAL, 57, 59);
    this.weight = pendulum(dial, sheet, false);
    this.hour = spindle(dial, sheet, 'hour', 329, 367, DIAL, 57, 59);
    this.minute = spindle(dial, sheet, 'minute', 329, 367, DIAL, 11, 71);
    this.minute.scale.set(0.93);
    this.minuteShade.scale.set(0.93);
    part(dial, sheet, 'hub', 313, 351);
  }

  /** The escapement moves the minute train without arresting the sweep. @hot */
  frame(t: number, tooth: number) {
    const minute = ((t * 0.78 + tooth * 0.22) * TURN) / LAP;
    this.minute.rotation = minute;
    this.minuteShade.rotation = minute;
    this.hour.rotation = minute / 12;
    this.hourShade.rotation = minute / 12;
    const swing = 0.415 * Math.sin(Math.PI * t);
    this.weight.arm.rotation = swing;
    this.shadow.arm.rotation = swing;
    const turn = (tooth * TURN) / 28;
    this.weight.balance.rotation = turn;
    this.shadow.balance.rotation = turn;
  }
}

/** Wind up before XII, spit the eyes out, then let the springs ring down. @hot */
function cuckoo(t: number) {
  const at = (t + 2.065) % LAP;
  if (at > 1.65) return 0;
  const load = ease.smoothstep(at / 0.28);
  const release = ease.smoothstep((at - 0.28) / 0.128);
  const snatch = ease.smoothstep((at - 0.505) / 0.25);
  const tail = Math.max(0, at - 0.755);
  const ring = Math.sin(18.5 * tail) * (1 - ease.smoothstep(tail / 0.89));
  return 0.18 * (release - load) + 0.54 * (release - snatch) - 0.105 * ring;
}

class SpringEye {
  private readonly eye: Sprite;
  private readonly spring: Container;
  private readonly length: number;
  private readonly pitch: number;
  private readonly side: number;

  constructor(layer: Container, sheet: Texture, name: 'nearEye' | 'farEye') {
    const near = name === 'nearEye';
    this.side = near ? -1 : 1;
    const mount = new Container({ x: near ? 327 : 355, y: near ? 211 : 212 });
    this.spring = layer.addChild(mount);
    const steel = part(mount, sheet, 'steel');
    steel.anchor.set(8 / 60, 47 / 56);
    steel.rotation = 0.55;
    this.eye = part(layer, sheet, name);
    this.eye.anchor.set(0.5);
    const x = (near ? 385 : 422) - mount.x;
    const y = (near ? 172 : 183) - mount.y;
    this.length = Math.hypot(x, y);
    this.pitch = Math.atan2(y, x);
  }

  /** The coils stretch along their axis. The glass eyes stay round. @hot */
  frame(t: number) {
    const kick = cuckoo(t + this.side * 0.031);
    const vibration = Math.sin(t * Math.PI + this.side * 0.7) * 0.018;
    const distance = this.length * (1 + kick + vibration);
    const angle = this.pitch + this.side * (kick * 0.2 + vibration);
    this.spring.scale.x = (distance - 2) / 54;
    this.spring.rotation = angle;
    this.eye.position.set(
      this.spring.x + Math.cos(angle) * distance,
      this.spring.y + Math.sin(angle) * distance,
    );
    this.eye.rotation = this.side * kick + 2 * vibration;
  }
}

function driveWheel(layer: Container, sheet: Texture) {
  part(layer, sheet, 'cliff', 381, 482);
  const shaft = spindle(layer, sheet, 'drive', 425, 526, RIM, 44.2, 44.4);
  part(layer, sheet, 'drivePin', 405, 506);
  part(layer, sheet, 'carving', 380, 476);
  part(layer, sheet, 'chain', 395, 489);
  part(layer, sheet, 'snow', 403, 542);
  return shaft;
}

/** Moving parts of the clock painting, in its own pixels on every graphics tier. */
export class ClockTower {
  readonly view = new Container({ label: 'clock-tower' });
  private readonly dial: Dial;
  private readonly damage = new MidwayWreck();

  /** The same jam throws both tower faces into reverse, including a hidden mirror. */
  wreck(seconds: number) {
    this.damage.begin(seconds);
  }

  /** Every landed kick takes the clock back one more tooth. */
  kick(seconds: number, side: Side) {
    this.damage.kick(seconds, side);
  }
  private readonly wheel: Container;
  private readonly pinion: Container;
  private readonly lower = new Container({ label: 'lower-clock' });
  private readonly drive: Container;
  private readonly left: SpringEye;
  private readonly right: SpringEye;

  constructor(picture: Texture, sheet: Texture) {
    this.view.scale.set(picture.width / 1368, picture.height / 912);
    part(this.view, sheet, 'stars', 510, 38);
    this.wheel = spindle(
      this.view,
      sheet,
      'wheel',
      566,
      133,
      BRASS,
      50.95,
      45.95,
    );
    this.pinion = spindle(
      this.view,
      sheet,
      'pinion',
      644,
      69,
      PINION,
      30.7,
      25.9,
    );
    part(this.view, sheet, 'wheelPin', 552, 120);
    part(this.view, sheet, 'pinionPin', 634, 59);
    part(this.view, sheet, 'eaves', 312, 144);
    this.right = new SpringEye(this.view, sheet, 'farEye');
    this.left = new SpringEye(this.view, sheet, 'nearEye');
    this.dial = new Dial(sheet);
    this.view.addChild(this.dial.view, this.lower);
    this.drive = driveWheel(this.lower, sheet);
    this.frame(0, 0, 1, 0);
  }

  /**
   * During travel Pixi fades each sprite separately. Hold the painted pose
   * through that dissolve so a turning hand never shows its old position.
   * @hot
   */
  frame(time: number, _tier: number, cutoff = 1, fadeDuration = 0) {
    this.view.alpha =
      fadeDuration > 0 ? ease.smoothstep((time - fadeDuration) / 0.15) : 1;
    const t = Math.max(0, time - fadeDuration - (fadeDuration > 0 ? 0.15 : 0));
    const backwards = t - clockSlip(this.damage.sample(time));
    const second = Math.floor(backwards);
    const phase = backwards - second;
    const tooth = second + phase * 0.53 + 0.47 * ease.smoothstep(phase / 0.26);
    this.wheel.rotation = (tooth * TURN) / 24;
    this.pinion.rotation = (-tooth * TURN) / 12;
    this.dial.view.visible = cutoff * 912 >= 456;
    this.dial.frame(backwards, tooth);
    this.lower.visible = cutoff * 912 >= 572;
    this.drive.rotation = (-tooth * TURN) / 28;
    this.left.frame(t);
    this.right.frame(t);
  }
}
