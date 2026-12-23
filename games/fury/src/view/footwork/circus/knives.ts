import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { TapeFrame } from '../videotape/projection';
import { circusPiece, ringBurst } from './pieces';

const TURN = Math.PI * 2;
const HANDLE = 66;

function incoming(p: TapeFrame, travel: number, fly: number) {
  // Land point-first along the tangent, then unwind into the moving socket.
  const pitch = Math.atan2(406 * p.u, travel);
  const turn = p.side > 0 ? 2 : -1;
  return pitch + TURN * (turn + p.side * (fly - 1));
}

class Knife {
  readonly view: Container;
  private readonly edge = new Point();
  private readonly socket = new Point();
  private readonly angle: number;
  private readonly index: number;

  constructor(art: FuryArt, stage: Container, id: number) {
    const part = id === 0 || id === 4 ? 'return knife' : 'throwing knife';
    this.view = circusPiece(art, stage, 8, part, 280, 130);
    this.index = id;
    this.angle = 0.2 + (TURN * id) / 8;
    this.socket.set(111 * Math.cos(this.angle), 111 * Math.sin(this.angle));
  }

  lodge(p: TapeFrame, stage: Container, wheel: Container) {
    const index = this.index;
    const { u, tick: t, a, w, side } = p;
    const hit = index === 0 || index === 4;
    const target = a.targets[index === 0 ? 0 : 1];
    const fly = ease.smoothstep((t - a.tick + 27 - index) / (27 - index));
    const sink = hit
      ? ease.outQuad((t - a.tick - 3) / 12)
      : ease.outCubic((t - a.tick + 21 - index * 2) / 17);
    stage.toLocal(this.socket, wheel, this.edge);
    const start = p.cx - side * 0.84 * w;
    const x = hit ? start + (target.x - start) * fly : start;
    const y = hit ? target.y - 406 * u * fly * (1 - fly) : u * index * 37;
    const rest = this.angle + Math.PI + wheel.rotation;
    this.view.position.set(
      x + (this.edge.x - x) * sink,
      y + (this.edge.y - y) * sink,
    );
    // After the assistant escapes the other six knives flip and bite hilt-first into the wheel.
    const reverse = ease.smoothstep((t - 160 - index) / 34);
    const launch = hit
      ? incoming(p, target.x - start, fly)
      : rest - side * TURN;
    this.view.rotation =
      launch + (rest - launch) * sink - side * Math.PI * reverse;
    this.view.x += HANDLE * u * reverse * Math.cos(this.view.rotation);
    this.view.y += HANDLE * u * reverse * Math.sin(this.view.rotation);
    this.view.scale.set(0.309 * u);
    this.view.visible = sink > 0 || (hit && fly > 0);
  }
}

class Arm {
  private readonly wrist;
  private readonly release;
  private readonly glove: Point;
  private readonly pin = new Point();
  private readonly action: Container;
  private readonly n: number;

  constructor(
    art: FuryArt,
    stage: Container,
    assistant: Container,
    index: number,
  ) {
    this.n = index;
    this.action = stage;
    const left = index === 0;
    const x = left ? 116 : 170;
    const trim = left
      ? [
          15, 30, 53, 30, 84, 75, 108, 90, 120, 101, 123, 108, 121, 115, 115,
          118, 108, 115, 93, 106, 65, 92, 18, 80,
        ]
      : [
          169, 110, 170, 104, 181, 93, 220, 69, 235, 35, 282, 30, 282, 82, 222,
          100, 198, 111, 182, 118, 175, 118, 170, 115,
        ];
    this.wrist = circusPiece(art, assistant, 9, 'throwing arm', x, 106, trim);
    this.wrist.position.set(x - 144, 106 - 145);
    this.glove = new Point((left ? 42 : 250) - x, -48);
    this.release = new Knife(art, stage, left ? 0 : 4);
  }

  throwBack(p: TapeFrame, wheel: Container) {
    const { b, tick: t, side, u } = p;
    const draw = ease.outCubic((t - 94) / 14);
    const swing = ease.smoothstep((t - b.tick + 39) / 17);
    const finish = ease.outQuad((t - b.tick - 1) / 16);
    const fly = ease.smoothstep((t - b.tick + 22) / 22);
    const escape = ease.linear((t - b.tick - 3) / 25);
    const dir = this.n === 0 ? -1 : 1;
    this.wrist.rotation = dir * (draw * 0.62 - swing * 1.32 + finish * 0.6);
    this.release.lodge(p, this.action, wheel);
    if (t < 94) return;
    this.action.toLocal(this.glove, this.wrist, this.pin);
    const blade = this.release.view;
    const lift = ease.smoothstep((t - 94) / 20);
    const goal = b.targets[this.n] ?? b;
    const grip = dir < 0 ? -Math.PI + 0.56 : -0.56;
    const aim = side === 1 ? -Math.PI + 0.07 : 0.07;
    const angle = grip + (aim - grip) * swing + side * fly * TURN;
    const x = this.pin.x + 74 * u * Math.cos(angle);
    const y = this.pin.y + 74 * u * Math.sin(angle);
    const holdX = blade.x + (x - blade.x) * lift;
    const holdY = blade.y + (y - blade.y) * lift;
    const spin = blade.rotation - side * TURN * 2 - TURN;
    blade.position.set(
      holdX + (goal.x - holdX) * fly - side * p.w * 0.41 * escape,
      holdY +
        (goal.y - holdY) * fly -
        u * (218 * fly * (1 - fly) + dir * 61 * escape),
    );
    blade.visible = escape < 1;
    blade.rotation = spin + (angle - spin) * lift - dir * 0.5 * escape;
    blade.scale.set(u * (0.309 + 0.037 * lift));
  }
}

/** The pinned assistant catches two knives, escapes the wheel and turns it into the last blade. */
export class KnifeInsurance {
  readonly view = new Container({ label: 'Knife Insurance', visible: false });
  private readonly wheel;
  private readonly knives;
  private readonly assistant = new Container({ label: 'knife assistant' });
  private readonly arms;
  private readonly burst = ringBurst();

  constructor(art: FuryArt) {
    this.wheel = circusPiece(art, this.view, 7, 'knife wheel');
    this.knives = [1, 2, 3, 5, 6, 7].map((i) => new Knife(art, this.view, i));
    this.view.addChild(this.assistant);
    circusPiece(
      art,
      this.assistant,
      9,
      'assistant cape',
      144,
      145,
      [
        0, 77, 58, 91, 93, 106, 103, 110, 111, 109, 115, 102, 113, 96, 108, 91,
        84, 75, 68, 55, 69, 8, 193, 8, 192, 75, 181, 93, 179, 101, 178, 112,
        183, 115, 197, 111, 245, 90, 287, 80, 287, 286, 0, 286,
      ],
    );
    this.arms = Array.from(
      { length: 2 },
      (_, i) => new Arm(art, this.view, this.assistant, i),
    );
    this.view.addChild(this.burst);
  }

  private leap(p: TapeFrame) {
    const { u, side, tick: t } = p;
    const free = ease.smoothstep((t - 89) / 31);
    const pass = ease.smoothstep((t - 119) / 39);
    const exit = ease.inQuad((t - 161) / 46);
    const x = p.cx - side * p.w * (0.057 + 0.114 * pass + 0.58 * exit);
    const y =
      p.ground - u * (191 + 92 * p.headroom - 37 * pass) - p.h * 0.54 * exit;
    const peak = 4 * free * (1 - free);
    this.assistant.visible = exit < 1;
    this.assistant.position.set(
      this.wheel.x + (x - this.wheel.x) * free,
      this.wheel.y + (y - this.wheel.y) * free - 68 * u * peak,
    );
    this.assistant.rotation =
      (this.wheel.rotation - side * TURN * 2) * (1 - free) +
      side * (0.44 * pass + 4 * exit);
    this.assistant.scale.set(u * (0.662 + 0.161 * free));
  }

  /** The weapon tips meet their individual targets, including two enemies at different heights. */
  draw(p: TapeFrame) {
    p.c.carrier = this.knives[1]?.view;
    const { tick: t, u, c, side, w } = p;
    const arrive = 1 - ease.outCubic(t / 35);
    const wind = ease.smoothstep(t / 121);
    const cut = ease.smoothstep((t - 157) / (c.tick - 157));
    const leave = ease.inQuad((t - c.tick - 6) / 44);
    const x = p.cx + side * w * (0.246 - 0.038 * p.headroom + 0.62 * arrive);
    const y = p.ground - u * (155 + 131 * p.headroom);
    const size = u * (0.86 + 0.11 * cut);
    const edge = 111 * size + HANDLE * u;
    this.wheel.position.set(
      x + (c.x - x) * cut - side * w * 1.19 * leave,
      y +
        (c.y - edge - y) * cut -
        u * (178 * cut * (1 - cut) + 569 * leave * (1 - leave)),
    );
    this.wheel.rotation =
      side * (TURN * (2 * wind + cut * 2 + leave * 1.6)) - 0.2 * cut;
    this.wheel.scale.set(size);
    this.leap(p);
    for (const knife of this.knives) knife.lodge(p, this.view, this.wheel);
    for (const arm of this.arms) arm.throwBack(p, this.wheel);
    const flash = ease.outQuad((t - 87) / 23);
    this.burst.visible = p.a.struck && flash > 0 && flash < 1;
    this.burst.position.copyFrom(this.wheel.position);
    this.burst.scale.set(1.94 * flash * u);
    this.burst.alpha = 1 - flash;
  }
}
