import { Graphics, Sprite, type Text } from 'pixi.js';
import { SPECIALS } from '../../content/specials';
import {
  nextSpecial,
  specialCharge,
  specialReady,
} from '../../sim/combat/charge';
import { SPECIAL_COST, type SpecialId } from '../../sim/types/special';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { Layout } from '../stage';
import { Dentures } from './dentures';
import { fitWord, Keycap, inkLabel } from './keycap';

const COLORS = {
  charging: 0x793fc6,
  saved: 0x793fc6,
  ready: 0xffbe1e,
  firing: 0xe8872b,
};

type State = keyof typeof COLORS;

function keyState(s: FuryState, amount: number): State {
  if (s.meter.special) return 'firing';
  if (specialReady(s)) return 'ready';
  return amount === SPECIAL_COST ? 'saved' : 'charging';
}

/** The manual weapon keeps its move and charge on the key that spends it. */
export class SpecialPad {
  private readonly cap = new Keycap();
  readonly view = this.cap.view;
  private readonly title = inkLabel('SPECIAL', 50);
  private readonly captions = new Map<'move' | number, Text>();
  private caption = inkLabel('', 30);
  private readonly icon = new Sprite();
  private readonly flash = new Graphics()
    .poly([
      -0.55, 0.17, -0.39, 0.11, -0.61, -0.24, -0.33, -0.2, -0.38, -0.43, -0.18,
      -0.34, -0.16, -0.48, 0.09, -0.34, 0.28, -0.46, 0.31, -0.28, 0.53, -0.32,
      0.39, -0.1, 0.61, -0.08, 0.41, 0.07, 0.49, 0.22, 0.24, 0.2, 0.21, 0.37,
      -0.28, 0.35, -0.21, 0.16,
    ])
    .fill(0xffffff);
  private readonly steps: Dentures;
  private baseX = 0;
  private sway: Side = 1;
  private readonly art: FuryArt;
  private move: SpecialId | null = null;
  private amount = -1;
  private state: State = 'charging';
  private lift = 0;

  constructor(art: FuryArt) {
    this.art = art;
    this.steps = new Dentures(art.common('carnage/tooth'));
    this.icon.anchor.set(0.5);
    this.cap.top.addChild(
      this.flash,
      this.steps,
      this.icon,
      this.title,
      this.caption,
    );
  }

  /** A spent move stays on the pad until its last hit lands. */
  update(s: FuryState, layout: Layout, dt: number) {
    const current = s.meter.special;
    const move = current?.id ?? nextSpecial(s);
    const amount = specialCharge(s);
    const state = keyState(s, amount);
    if (state === 'firing' && this.state !== state) this.cap.press();
    const changed = this.cap.lay(layout.pads.S, COLORS[state], dt);
    if (amount > this.amount && this.amount >= 0 && this.state === 'charging') {
      this.lift = 1;
      this.sway = s.pony.lastKick.side;
    }
    if (
      changed ||
      move !== this.move ||
      amount !== this.amount ||
      state !== this.state
    ) {
      this.move = move;
      this.amount = amount;
      this.state = state;
      this.paint(layout, move, s.pony.lastKick.side);
    }
    this.steps.advance(layout, dt);
    this.shake(dt);
  }

  private shake(dt: number) {
    this.lift = Math.max(0, this.lift - dt * 3.3);
    const jolt = Math.sin(this.lift * Math.PI * 3) * this.lift * this.sway;
    this.icon.x = this.baseX + jolt * this.cap.faceHeight * 0.087;
    this.icon.y = this.cap.faceHeight * (0.5 - Math.abs(jolt) * 0.12);
    this.icon.rotation = -0.12 + jolt * 0.49;
  }

  /** Keep each of the five counts and a single line for every move name. */
  private useCaption(titled: boolean) {
    const key = titled ? 'move' : this.amount;
    let label = this.captions.get(key);
    if (!label) {
      label =
        this.captions.size === 0
          ? this.caption
          : this.cap.top.addChild(inkLabel('', 30));
      this.captions.set(key, label);
    }
    if (this.caption === label) return;
    this.caption.visible = false;
    this.caption = label;
    this.caption.visible = true;
  }

  private paint(layout: Layout, id: SpecialId, side: Side) {
    const { w } = layout.pads.S;
    const h = this.cap.faceHeight;
    this.icon.texture = this.art.stunt(id);
    const icon = Math.min(w * 0.27, h * 0.92);
    const start = (w - Math.min(w * 0.91, icon + h * 2.78)) / 2;
    const width = w - start * 2 - icon;
    this.icon.setSize(icon);
    this.baseX = start + icon * 0.47;
    this.flash.position.set(this.baseX, h * 0.5);
    this.flash.scale.set(icon * 0.91);
    this.flash.tint = this.state === 'ready' ? 0xfff5b1 : 0x4c247e;
    const center = start + icon + width * 0.5;
    const density = layout.board.density;
    const titled = this.state !== 'charging';
    this.useCaption(titled);
    this.title.tint = this.state === 'ready' ? 0xfff5cb : 0xffffff;
    fitWord(this.title, center, h * 0.323, width * 0.96, h * 0.52, density);
    const roomy = width > h * 2.4 && h >= 55;
    const digits = Math.min(roomy ? width * 0.44 : width * 0.32, h * 1.24);
    const gap = Math.max(h * 0.05, 3);
    const pitch = Math.max(
      1,
      Math.min(h * 0.232, (width * 0.94 - digits - gap) / (SPECIAL_COST + 0.4)),
    );
    const strip = pitch * (SPECIAL_COST + 0.4);
    const mid = h * 0.704;
    const amount = this.state === 'firing' ? null : this.amount;
    this.steps.setCharge(amount, side, center + (digits + gap) / 2, mid, pitch);
    if (titled) {
      this.caption.text =
        this.state === 'saved' ? 'BANKED' : SPECIALS[id].name + '!';
      this.caption.tint = 0xffffff;
      fitWord(this.caption, center, mid, width * 0.96, h * 0.385, density);
      return;
    }
    this.caption.text =
      this.amount + '/' + SPECIAL_COST + (roomy ? ' KICKS' : '');
    this.caption.tint = 0xffe387;
    fitWord(
      this.caption,
      center - (strip + gap) / 2,
      mid,
      digits,
      h * 0.39,
      density,
    );
  }
}
