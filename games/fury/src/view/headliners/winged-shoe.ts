import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { fitScoreboard, fitSky } from '../controls/scoreboard';
import { KNOCKOUT_CUES } from '../../content/finish';

type WingFit = {
  width: number;
  cx: number;
  lane: number;
  portrait: boolean;
  board: ReturnType<typeof fitScoreboard>;
  sky: ReturnType<typeof fitSky>;
};

const CELL = 288;
const TEETH = 12;
const { outCubic, smoothstep } = ease;
const SIDES = [-1, 1] as const;

function joint(parent: Container, art: FuryArt, part: number, label: string) {
  const sprite = parent.addChild(new Sprite(art.seraph(part)));
  sprite.label = label;
  sprite.anchor.set(0.5);
  return sprite;
}

/** Each wing beats around the brass socket at the heel. */
class Pinion extends Container {
  private readonly eye: Sprite;
  private readonly side: number;
  private readonly low: boolean;

  constructor(art: FuryArt, side: number, low: boolean) {
    super({ label: low ? 'lower pinion' : 'upper pinion' });
    this.side = side;
    this.low = low;
    const feathers = joint(this, art, 1, 'quills');
    feathers.anchor.set(0.12, 0.87);
    feathers.scale.set(1 / CELL);
    this.eye = joint(this, art, 3, 'watcher');
    this.eye.position.set(0.22, -0.22);
    if (low) feathers.tint = 0xffbd83;
  }

  flap(t: number, stop: number, pop: number, handoff: number) {
    this.visible = !this.low || (stop >= 14 && handoff < 0.95);
    if (!this.visible) return;
    const echo =
      Math.cos((t - 0.095) * 19) * Math.max(0, 1 - Math.abs(t - 0.095) * 2);
    const tucked = this.low ? smoothstep(handoff / 0.95) : 0;
    const reach = 0.33 + 0.12 * handoff;
    const span =
      (0.43 + 0.56 * pop) *
      (1 - 0.49 * handoff) *
      (this.low ? 0.83 * (1 - tucked) : 1);
    const folded = 1.29 + 0.38 * smoothstep((t + 0.14) / 0.14);
    const tilt =
      folded * (1 - pop) + pop * (0.32 - 0.31 * echo + 0.09 * handoff);
    this.position.set(
      this.side * reach,
      this.low ? 0.2 * (1 - tucked) : 0.08 + 0.1 * pop - 0.18 * handoff,
    );
    this.scale.set(this.side * span, span);
    this.rotation = this.side * (tilt + (this.low ? 0.63 : 0));
    this.eye.visible = stop >= (this.low ? 29 : 19);
    const gape = blink(t - (this.low ? 0.23 : 0.27) - this.side * 0.035);
    this.eye.scale.set(0.26 / CELL, (gape * 0.26) / CELL);
  }
}

function blink(t: number) {
  return Math.min(1, Math.abs(t) * 17);
}

function molars(stop: number) {
  if (stop < 11) return 0;
  if (stop < 19) return 4;
  return stop < 29 ? 8 : TEETH;
}

/** A horseshoe ascends from the killing blow, unfurls and hands its wings to the verdict. */
export class WingedShoe extends Container {
  private readonly wings: Pinion[] = [];
  private readonly teeth: Sprite[] = [];
  private readonly face = new Container();
  private readonly shoe: Sprite;
  private readonly crown: Sprite;
  private readonly eye: Sprite;
  private readonly grin: Sprite;

  constructor(art: FuryArt) {
    super({ label: 'winged horseshoe' });
    this.visible = false;
    for (const low of [true, false])
      for (const side of SIDES)
        this.wings.push(this.addChild(new Pinion(art, side, low)));
    this.addChild(this.face);
    this.shoe = joint(this.face, art, 0, 'golden shoe');
    this.eye = joint(this.face, art, 3, 'evil eye');
    this.grin = joint(this.face, art, 4, 'shit-eating grin');
    this.crown = joint(this.face, art, 2, 'crown');
    this.grin.anchor.y = 0.17;
    for (let i = 0; i < TEETH; i++)
      this.teeth.push(joint(this, art, 5, 'royal molar'));
  }

  private expression(t: number, stop: number, kick: number) {
    const yell = smoothstep((t + 0.06) / 0.16);
    const bob = Math.sin(t * 23) * Math.max(0, 1 - Math.abs(t) * 2.3);
    this.face.rotation = -0.04 - 0.12 * bob;
    this.shoe.scale.set((1 + 0.09 * kick) / CELL, (1 - 0.11 * kick) / CELL);
    this.crown.visible = stop >= 2;
    this.crown.position.set(0.08 * bob, -0.44 - 0.18 * kick);
    this.crown.scale.set(0.46 / CELL);
    this.crown.rotation = 0.17 + bob * 0.29;
    this.eye.visible = stop >= 5;
    this.eye.position.set(-0.05 * bob, -0.07 - 0.07 * yell);
    this.eye.scale.set(
      0.43 / CELL,
      ((0.37 + 0.15 * kick) * blink(t + 0.115)) / CELL,
    );
    this.grin.visible = stop >= 9;
    this.grin.position.y = 0.09;
    this.grin.rotation = bob * 0.24;
    this.grin.scale.set(
      0.53 / CELL,
      (0.1 + 0.43 * yell + 0.16 * kick + bob * yell * 0.13) / CELL,
    );
  }

  private scatter(t: number, stop: number) {
    const count = molars(stop);
    const out = outCubic(t / 0.5);
    let i = 0;
    for (const tooth of this.teeth) {
      tooth.visible = i < count && t >= 0 && t < 0.85;
      if (tooth.visible) {
        const spin = i % 2 ? -1 : 1;
        const a = (i * 2 * Math.PI) / count + out * 1.16 + 1.9 * t;
        const r = out * (1.37 + 0.22 * spin);
        tooth.position.set(
          Math.cos(a) * r,
          Math.sin(a) * r * 0.45 + 0.66 * t * t,
        );
        tooth.rotation = a + spin * 6 * t;
        tooth.scale.set(
          ((0.2 + 0.055 * Math.sin(a)) * out * smoothstep((0.85 - t) / 0.32)) /
            CELL,
        );
      }
      i++;
    }
  }

  /** The badge and the hand lettering share one centre in every orientation. */
  pose(
    age: number,
    layout: WingFit,
    startX: number,
    startY: number,
    stop: number,
    press: Side | 0,
  ) {
    this.visible = age > 0.12 && age < 1.46;
    if (!this.visible) return;
    const { width, cx, lane, sky, board, portrait } = layout;
    const t = age - KNOCKOUT_CUES.breakup;
    const up = outCubic((age - 0.08) / 0.3);
    const pop = outCubic(t / 0.12);
    const kick = pop * (1 - smoothstep((t - 0.055) / 0.18));
    const handoff = smoothstep((age - KNOCKOUT_CUES.verdict + 0.08) / 0.21);
    const fade = smoothstep((1.46 - age) / 0.29);
    const foot = portrait ? board.bottom : board.top;
    const size = Math.min(
      width * 0.31,
      (lane - foot) * (stop < 2 ? 0.73 : 0.63),
    );
    // Leave the centre for the two closing jaws. The burst throws the wings open.
    const clear = press ? 1 - smoothstep(t / 0.22) : 0;
    const pressure = smoothstep((t + 0.18) / 0.18) * (1 - pop);
    const arrive = smoothstep((age - 0.12) / 0.19);
    const scale =
      size * arrive * (1 - 0.18 * pressure + kick * 0.13) * (1 - 0.32 * clear);
    const peak = foot + (lane - foot) * (0.605 - 0.335 * clear);
    const mid = (sky.top + sky.bottom) * 0.5;
    const wordX = (sky.left + sky.right) * 0.5;
    this.position.set(
      startX +
        (cx - 0.228 * width * press * clear * (1 - pop) - startX) * up +
        (wordX - cx) * handoff,
      startY + (peak - startY) * up + (mid - peak) * handoff,
    );
    const widthOfWord = Math.min(
      Math.min(wordX - board.left, board.right - wordX) * 0.91,
      sky.right - sky.left,
      (sky.bottom - sky.top) * 1.8,
    );
    this.scale.set(scale + (widthOfWord - scale) * handoff);
    this.alpha = fade;
    this.face.scale.set(1 - handoff);
    this.face.visible = handoff < 1;
    this.expression(t, stop, kick);
    for (const wing of this.wings) wing.flap(t, stop, pop, handoff);
    this.scatter(t, stop);
  }
}
