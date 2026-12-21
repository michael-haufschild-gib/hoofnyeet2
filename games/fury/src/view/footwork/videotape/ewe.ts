import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { filmProp, type TapeFrame } from './projection';

const TURN = 2 * Math.PI;
const GRAB = 157;

function recovery(p: TapeFrame) {
  return ease.smoothstep((p.tick - p.d.tick - 2) / 21);
}

function tooth() {
  return new Graphics()
    .poly([-5, 1, -5, -5, -1, -8, 5, -2, 5, 1])
    .fill(0x271a2c)
    .poly([-3, -1, -3, -5, -1, -6, 3, -1])
    .fill(0xfce1ad);
}

function sparks() {
  const g = new Graphics({ label: 'grip sparks' });
  for (let i = 0; i < 13; i++) {
    const a = i * 2.34;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const r = 28 + 16 * (i % 5);
    g.poly([
      dx * 11,
      dy * 11,
      dx * r * 0.44 - dy * 5,
      dy * r * 0.44 + dx * 5,
      dx * r,
      dy * r,
      dx * r * 0.44 + dy * 4,
      dy * r * 0.44 - dx * 4,
    ])
      .fill(i % 3 === 0 ? 0xffc820 : 0xc41037)
      .circle(dx * (r + 6), dy * (r + 6), 3 + (i % 5))
      .fill(0xf32648);
  }
  return g;
}

function scythe() {
  return new Graphics({ label: 'saw wake' })
    .moveTo(-224, 19)
    .quadraticCurveTo(-239, 159, -74, 184)
    .quadraticCurveTo(-192, 145, -201, 18)
    .fill(0x901137)
    .moveTo(-221, 28)
    .quadraticCurveTo(-223, 144, -111, 172)
    .quadraticCurveTo(-206, 135, -211, 24)
    .fill(0xff4043)
    .moveTo(-196, 20)
    .quadraticCurveTo(-181, 114, -81, 131)
    .quadraticCurveTo(-181, 93, -173, 17)
    .fill(0xffbd26)
    .moveTo(203, -4)
    .quadraticCurveTo(222, -154, 64, -202)
    .quadraticCurveTo(202, -135, 183, -16)
    .fill(0xeb1b61)
    .moveTo(213, -48)
    .quadraticCurveTo(224, -153, 114, -204)
    .quadraticCurveTo(214, -162, 209, -61)
    .fill(0xffb748);
}

/** Three cuts before the last sheep grabs the blade. The motor and the sheep become opposite weights. */
export class FinalGirl {
  readonly view = new Container({ label: 'Final Girl', visible: false });
  private readonly blade;
  private readonly motor;
  private readonly ewe;
  private readonly chain;
  private readonly spray = sparks();
  private readonly wake = scythe();

  constructor(art: FuryArt) {
    this.view.addChild(this.wake);
    this.blade = filmProp(art, this.view, 11, 'saw teeth', 197, 184);
    this.blade.rotation = -0.054;
    this.blade.scale.set(0.797);
    this.chain = Array.from({ length: 18 }, () => this.view.addChild(tooth()));
    this.motor = filmProp(art, this.view, 10, 'saw motor', 192, 212);
    this.motor.scale.set(0.53);
    this.ewe = filmProp(art, this.view, 9, 'prom ewe', 262, 73);
    this.ewe.scale.set(-0.76, 0.76);
    this.view.addChild(this.spray);
  }

  private whirr(t: number, grip: number) {
    const vibration = Math.sin(t * 0.73);
    this.motor.position.set(
      -132 + 2 * vibration,
      -32 + 1.4 * Math.cos(t * 0.91),
    );
    this.motor.rotation = 0.028 * vibration;
    for (let i = 0; i < this.chain.length; i++) {
      const bit = this.chain[i];
      if (!bit) continue;
      const up = i < 9;
      const k = (t * 2.9 + 16 * (i % 9)) % 144;
      bit.position.set(up ? k - 102 : 42 - k, up ? -64 : 1);
      bit.rotation = up ? 0 : Math.PI;
    }
    this.spray.rotation = grip * 0.038;
    this.spray.alpha = 1 - ease.smoothstep((grip - 68) / 38);
  }

  private catchBlade(p: TapeFrame) {
    const grip = p.tick - GRAB;
    const reach = ease.inQuad(-grip / 29);
    const yank = ease.smoothstep((grip - 8) / 14);
    // Kick her heels above a low cut, hang underneath a high one.
    const low = ease.smoothstep((p.d.y / p.u - 90) / 125);
    const tuck = ease.smoothstep((p.tick - p.d.tick + 28) / 22);
    const swing = recovery(p);
    const tremor = Math.sin(0.28 * grip) * 0.084;
    this.ewe.visible = grip >= -29;
    this.ewe.position.set(
      (reach * p.w * 0.76) / this.view.scale.y,
      reach * 115,
    );
    this.ewe.rotation =
      0.58 * reach +
      0.14 -
      0.68 * yank +
      (1.87 - 3.12 * low) * tuck * (1 - swing) +
      0.61 * swing +
      tremor;
    this.spray.visible =
      grip >= 0 && (p.a.held || p.b.held || p.c.held || p.d.held);
    this.whirr(p.tick, grip);
  }

  private chase(p: TapeFrame) {
    const { u, tick: t, side, a, b, c, w } = p;
    const entry = 1 - ease.outQuad(t / a.tick);
    const first = ease.smoothstep((t - a.tick - 3) / (b.tick - a.tick - 3));
    const second = ease.smoothstep((t - b.tick - 3) / (c.tick - b.tick - 3));
    const drag = ease.smoothstep((t - c.tick - 3) / 30);
    const x =
      a.x + (b.x - a.x) * first + (c.x - b.x) * second + (p.cx - c.x) * drag;
    const y =
      a.y +
      (b.y - a.y) * first +
      (c.y - b.y) * second +
      (p.ground - p.d.launch * u - c.y) * drag;
    const arc =
      4 * (first * (1 - first) + second * (1 - second) + entry * (1 - entry));
    this.view.position.set(
      x - side * w * 0.99 * entry,
      y - u * ((118 + 37 * p.headroom) * arc + 95 * entry),
    );
    const aim = 0.77 + (1.03 + 0.12 * p.headroom) * (first - second);
    this.view.rotation = side * (aim - 0.77 * drag + entry * 2.26);
    this.wake.visible = false;
  }

  private whiplash(p: TapeFrame) {
    const { side, tick: t, u, d } = p;
    const spin = ease.smoothstep((t - GRAB - 4) / (d.tick - GRAB - 4));
    const leave = ease.inQuad((t - d.tick - 32) / 27);
    const arc = 4 * spin * (1 - spin);
    const bite = ease.smoothstep((t - d.tick + 28) / 28);
    const swing = recovery(p);
    const x = p.cx + side * p.w * 0.144 * arc;
    const y = p.ground - u * (d.launch - 68 * arc);
    const joint = d.targets[0];
    const wing = p.cx + side * p.w * (0.135 - 0.102 * p.narrow);
    const lift = p.ground - (214 + 92 * p.headroom) * u;
    this.view.position.set(
      x +
        (joint.x - x) * bite +
        (wing - joint.x) * swing +
        side * p.w * 0.89 * leave,
      y + (joint.y - y) * bite + (lift - joint.y) * swing - p.h * 0.68 * leave,
    );
    this.view.rotation =
      side * (spin * (TURN + 0.18) - 0.18 * swing + 4.5 * leave);
    this.wake.visible = spin > 0;
    this.wake.alpha = ease.smoothstep(spin * 3) * (1 - swing);
  }

  /** The blade socket stays at the hoof even on a jump straight to the double-lane payoff. */
  draw(p: TapeFrame) {
    const size = p.u * (0.832 + 0.168 * p.headroom);
    this.view.scale.set(size * p.side, size);
    if (p.tick < GRAB) this.chase(p);
    else this.whiplash(p);
    this.catchBlade(p);
  }
}
