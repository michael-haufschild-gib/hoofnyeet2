import { Container, Graphics, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Enemy } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stagePin } from './cameo';

const INK = 0x200d21;
const GOLD = 0xffbf09;
const LIP = 0xff7114;
const BLUE = 0x039dea;
const TOP = -0.29;
const { smoothstep } = ease;

// Keep the crest, goggles and outer feathers of the painted head. A cheek
// behind the hinged bill is exposed when it snaps shut.
function cheek() {
  return new Graphics({ label: 'cheek' })
    .moveTo(123, 147)
    .lineTo(172, 137)
    .lineTo(215, 151)
    .bezierCurveTo(215, 176, 216, 218, 188, 248)
    .lineTo(170, 241)
    .lineTo(153, 249)
    .lineTo(130, 210)
    .closePath()
    .fill(0x0061b9)
    .moveTo(120, 143)
    .lineTo(190, 136)
    .lineTo(214, 161)
    .quadraticCurveTo(209, 189, 180, 220)
    .lineTo(175, 207)
    .lineTo(160, 225)
    .lineTo(150, 208)
    .lineTo(134, 200)
    .lineTo(119, 168)
    .closePath()
    .fill(BLUE)
    .moveTo(191, 236)
    .quadraticCurveTo(209, 219, 211, 196)
    .quadraticCurveTo(197, 225, 180, 228)
    .lineTo(184, 239)
    .closePath()
    .fill(0x00418d);
}

function upper() {
  return new Graphics({ label: 'upper bill' })
    .moveTo(139, 164)
    .bezierCurveTo(155, 123, 233, 97, 253, 128)
    .quadraticCurveTo(260, 141, 242, 141)
    .quadraticCurveTo(206, 142, 157, 175)
    .closePath()
    .fill(LIP)
    .stroke({ width: 6, color: INK, join: 'round' })
    .moveTo(144, 162)
    .bezierCurveTo(167, 120, 240, 103, 251, 132)
    .quadraticCurveTo(213, 122, 148, 167)
    .closePath()
    .fill(GOLD)
    .moveTo(174, 138)
    .quadraticCurveTo(213, 110, 239, 125)
    .quadraticCurveTo(216, 118, 174, 138)
    .fill(0xfff6bb);
}

function lower() {
  return new Graphics({ label: 'lower bill' })
    .moveTo(-5, -6)
    .quadraticCurveTo(34, 2, 77, -2)
    .bezierCurveTo(88, -3, 83, 11, 70, 17)
    .quadraticCurveTo(23, 28, -8, 12)
    .closePath()
    .fill(LIP)
    .stroke({ width: 6, color: INK, join: 'round' })
    .moveTo(-2, 0)
    .quadraticCurveTo(30, 6, 79, 2)
    .quadraticCurveTo(67, 25, 1, 11)
    .closePath()
    .fill(GOLD)
    .moveTo(21, 8)
    .quadraticCurveTo(63, 10, 71, 5)
    .quadraticCurveTo(61, 15, 21, 8)
    .fill(0xfff6b5);
}

function throat() {
  // The two lips follow the same rays as the bill, regardless of gape.
  return new Graphics({ label: 'squawk' })
    .moveTo(-9, 0)
    .lineTo(77, -77)
    .quadraticCurveTo(47, 9, 72, 72)
    .closePath()
    .fill(INK)
    .moveTo(1, 0)
    .lineTo(66, -63)
    .quadraticCurveTo(45, 3, 61, 57)
    .closePath()
    .fill(0x650824)
    .moveTo(9, 6)
    .quadraticCurveTo(28, -26, 47, 4)
    .quadraticCurveTo(56, 17, 60, 56)
    .closePath()
    .fill(0xec3150)
    .moveTo(15, 4)
    .quadraticCurveTo(34, -17, 41, 8)
    .quadraticCurveTo(32, 1, 19, 12)
    .fill(0xff8c88);
}

function painted(
  art: FuryArt,
  cell: number,
  label: string,
  w: number,
  h: number,
) {
  const pin = new Container({ label });
  const piece = new Sprite(art.cutout('forelock', cell));
  piece.anchor.set(cell === 5 ? 0.57 : cell === 7 ? 0.14 : 0.5, 0.5);
  piece.setSize(w, h);
  pin.addChild(piece);
  return pin;
}

function shove(age: number) {
  if (age >= 0.39 || age < 0) return 0;
  return smoothstep(age / 0.045) * smoothstep((0.39 - age) / 0.27);
}

/** The jaw, tongue and rolling eye ride the face through a bank or a hit. */
export class AlarmFace {
  private readonly mouth = throat();
  private readonly jaw = lower();
  private readonly white;
  private readonly pupil;
  private readonly tongue;
  private readonly lids = new Graphics({ label: 'sleeping' })
    .moveTo(-25, -5)
    .quadraticCurveTo(-10, 17, 24, 1)
    .stroke({ width: 6, color: INK, cap: 'round' });

  constructor(rig: Container, art: FuryArt) {
    // Seat the existing wing stud over the wood without painting the feathers over the strike.
    stagePin(rig, 'hammer').addChild(
      new Graphics({ label: 'wing rivet' })
        .circle(0, 0, 9)
        .fill(INK)
        .circle(0, 0, 7)
        .fill(0x746476)
        .circle(0, -1.6, 5.4)
        .fill(0xc1b6b7)
        .ellipse(-2, -3.3, 2.6, 1.7)
        .fill(0xfffbed),
    );
    this.white = painted(art, 5, 'cuckoo eye', 95, 68);
    this.pupil = painted(art, 6, 'cuckoo pupil', 40, 31);
    this.tongue = painted(art, 7, 'clock tongue', 96, 55);
    const face = new Container({ label: 'alarm face' });
    face.pivot.set(138, 225);
    face.scale.set(132 / 288);
    stagePin(rig, 'beak').addChild(face);
    const orbit = new Graphics().ellipse(142, 129, 31, 30).fill(0x0361b6);
    const eye = new Container({ label: 'blink' });
    eye.position.set(142, 129);
    eye.addChild(this.white, this.pupil, this.lids);
    this.mouth.position.set(151, 162);
    this.jaw.position.copyFrom(this.mouth.position);
    this.tongue.position.set(172, 174);
    face.addChild(
      cheek(),
      orbit,
      eye,
      this.mouth,
      this.jaw,
      this.tongue,
      upper(),
    );
  }

  /** The beak opens on the throw, recoils on a hit and chatters between them. @hot */
  play(e: Enemy, time: number, load: number, impact: number) {
    const age = time - e.born;
    const cycle = age * 7.57;
    const ring = 0.5 + 0.5 * Math.sin(cycle * 2 - 0.84);
    const snap = shove(time - incident(e, impact));
    const attack =
      e.path.type === 'lunge'
        ? smoothstep((time - e.at + e.path.span + 0.12) / 0.18)
        : 0;
    const wide = Math.max(snap, attack, load * load);
    const gape =
      0.105 + 1.39 * Math.max(wide, smoothstep((ring - 0.22) / 0.74));
    this.tongue.visible = snap > 0.07;
    if (this.tongue.visible) {
      this.tongue.rotation = 0.56 + 0.25 * Math.sin(3 * cycle);
      this.tongue.scale.set(snap, Math.min(1, snap * 1.6));
    }
    this.jaw.rotation = TOP + gape;
    this.mouth.rotation = TOP + gape / 2;
    this.mouth.scale.set(Math.cos(gape / 2), Math.sin(gape / 2));
    const blink =
      1 - smoothstep((0.105 - Math.abs(((age + 0.09) % 1.63) - 0.12)) / 0.065);
    const strain = 0.24 * load;
    const open = Math.max(0.075, blink * (1 - strain) + snap * 0.2);
    this.lids.visible = open < 0.25;
    this.white.visible = this.pupil.visible = !this.lids.visible;
    this.white.scale.set(1 + 0.18 * snap, open);
    this.pupil.position.set(
      5 + 7 * Math.cos(cycle - 0.37) + snap * 3,
      (8 + 2 * Math.sin(cycle)) * open - 4,
    );
    this.pupil.scale.set(
      1 - 0.34 * wide,
      Math.max(0, open - 0.12) * (1 - 0.24 * wide),
    );
  }
}

function incident(e: Enemy, impact: number) {
  return Math.max(e.shove?.at ?? -10, impact > e.born ? impact : -10);
}
