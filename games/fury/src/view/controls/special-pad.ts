import { Graphics, Sprite } from 'pixi.js';
import { STEP } from '../../sim/tuning';
import { SPECIALS } from '../../content/specials';
import {
  nextSpecial,
  specialCharge,
  specialReady,
} from '../../sim/combat/charge';
import {
  specialCost,
  SPECIAL_TEETH,
  type SpecialId,
} from '../../sim/types/special';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { bankedAttack, powerLink } from '../specials/bank';
import type { Layout } from '../stage';
import { ringLettering } from './print';
import { Dentures } from './dentures';
import { fitWord, Keycap, inkLabel } from './keycap';

const COLORS = {
  charging: 0x793fc6,
  saved: 0x793fc6,
  ready: 0xffbe1e,
  firing: 0xe8872b,
};

type State = keyof typeof COLORS;

function keyState(s: FuryState, amount: number, cost: number): State {
  if (bankedAttack(s)) return 'firing';
  if (amount < cost) return 'charging';
  return specialReady(s) ? 'ready' : 'saved';
}

/** The manual weapon keeps its move and charge on the key that spends it. */
export class SpecialPad {
  private readonly cap = new Keycap();
  readonly view = this.cap.view;
  private readonly title = inkLabel('SPECIAL', 50);
  private readonly caption = ringLettering(30);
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
  private opening: {
    center: number;
    offset: number;
    digits: number;
    full: number;
  } | null = null;
  private sway: Side = 1;
  private readonly art: FuryArt;
  private checkpoint: FuryState['checkpoint'] | undefined;
  private first: SpecialId | undefined;
  private move: SpecialId | null = null;
  private amount = -1;
  private cost = 0;
  private hits = -1;
  private state: State = 'charging';
  private hint: 'POWER LINK' | 'TAP TO FIRE' | undefined;
  private freshUntil = 0;
  private firedAt: number | undefined;
  private lift = 0;

  constructor(art: FuryArt) {
    this.art = art;
    this.steps = new Dentures(art);
    this.icon.anchor.set(0.5);
    this.cap.top.addChild(
      this.flash,
      this.steps,
      this.icon,
      this.title,
      this.caption,
    );
  }

  // An unpaid draw can change at a new stop. Each payment records the following draw.
  private preview(s: FuryState) {
    if (this.checkpoint !== s.checkpoint) {
      this.checkpoint = s.checkpoint;
      this.first = undefined;
    }
    return s.tally.drawnSpecial ?? (this.first ??= nextSpecial(s));
  }

  /** A spent move stays on the pad until its last hit lands. */
  update(s: FuryState, layout: Layout, dt: number, pending = false) {
    const current = bankedAttack(s);
    const move = current?.id ?? this.preview(s);
    const amount = specialCharge(s);
    const cost = specialCost(s.stop);
    const state = keyState(s, amount, cost);
    const hint = this.direction(s, state);
    // A new bank can pay for a launch on the very tick the old move expires.
    if (current && this.firedAt !== current.startTick) this.cap.press();
    this.firedAt = current?.startTick;
    const changed = this.cap.lay(
      layout.pads.S,
      COLORS[state],
      dt,
      pending && state === 'ready',
    );
    const side = this.earned(s, amount, cost);
    const repaint =
      changed ||
      move !== this.move ||
      amount !== this.amount ||
      cost !== this.cost ||
      hint !== this.hint ||
      state !== this.state;
    if (repaint) {
      this.move = move;
      this.amount = amount;
      this.cost = cost;
      this.state = state;
      this.hint = hint;
      this.paint(layout, move, side);
    }
    this.steps.advance(layout, dt);
    if (this.opening) this.spread(layout);
    if (repaint || this.lift) this.shake(dt);
  }

  private direction(s: FuryState, state: State) {
    if (state !== 'ready') return;
    if (powerLink(s)) return 'POWER LINK';
    if (this.hint === 'POWER LINK')
      this.freshUntil = s.step + Math.round(0.8 / STEP);
    if (this.hint && s.step < this.freshUntil) return 'TAP TO FIRE';
    return;
  }

  /** A dry guard can restore the entire bank without a single kick. */
  private earned(s: FuryState, amount: number, cost: number) {
    const before = this.hits;
    this.hits = s.tally.hits;
    if (
      cost !== this.cost ||
      before < 0 ||
      before >= this.hits ||
      this.amount >= amount ||
      this.state !== 'charging'
    )
      return null;
    this.lift = 1;
    this.sway = s.pony.lastKick.side;
    return this.sway;
  }

  private shake(dt: number) {
    this.lift = Math.max(0, this.lift - dt * 3.3);
    const jolt = Math.sin(this.lift * Math.PI * 3) * this.lift * this.sway;
    this.icon.x = this.baseX + jolt * this.cap.faceHeight * 0.087;
    this.icon.y = this.flash.y - this.cap.faceHeight * Math.abs(jolt) * 0.12;
    this.icon.rotation = -0.12 + jolt * 0.49;
  }

  private paint(layout: Layout, id: SpecialId, side: Side | null) {
    const { w } = layout.pads.S;
    const h = this.cap.faceHeight;
    this.icon.texture = this.art.stunt(id);
    const icon = Math.min(w * 0.27, h * 0.92);
    const start = (w - Math.min(w * 0.91, icon + h * 2.78)) / 2;
    const width = w - start * 2 - icon;
    const digits = this.subtitle(id, width, h);
    // Settle the teeth against the move name so a hint never moves the grin or icon.
    const tucked = this.tuck(width, digits);
    if (this.hint) this.caption.text = this.hint;
    this.icon.setSize(tucked ? Math.min(icon, h * 0.62) : icon);
    this.baseX = start + icon * 0.47;
    this.flash.position.set(this.baseX, h * (tucked ? 0.36 : 0.5));
    this.flash.scale.set(this.icon.width * 0.91);
    this.flash.tint = this.state === 'ready' ? 0xfff5b1 : 0x4c247e;
    const center = start + icon + width * 0.5;
    const density = layout.board.density;
    this.title.tint = this.state === 'ready' ? 0xfff5cb : 0xffffff;
    fitWord(this.title, center, h * 0.323, width * 0.96, h * 0.52, density);
    this.lower(layout, side, center, width, digits, tucked);
  }

  private note(id: SpecialId, roomy: boolean) {
    if (this.state === 'saved') return 'BANKED';
    if (this.state !== 'charging') return SPECIALS[id].name + '!';
    return this.amount + '/' + this.cost + (roomy ? ' KICKS' : '');
  }

  private subtitle(id: SpecialId, width: number, h: number) {
    const titled = this.state !== 'charging';
    const roomy = width >= 78;
    this.caption.text = this.note(id, roomy);
    this.caption.tint =
      this.hint === 'POWER LINK' ? 0x84faff : titled ? 0xffffff : 0xffe387;
    return titled ? width * 0.57 : Math.min(width * 0.44, h * 1.24);
  }

  /** Move the grin under the icon before a long name shrinks below 13px. */
  private tuck(width: number, digits: number) {
    // Reserve room for 49/50 without moving the teeth when 9 rolls to 10.
    if (this.state === 'charging') return width < 152;
    const copy = this.caption.bounds;
    return width < 117 || digits * copy.height < 13 * copy.width;
  }

  private lower(
    layout: Layout,
    side: Side | null,
    center: number,
    width: number,
    digits: number,
    tucked: boolean,
  ) {
    const gap = this.charge(layout, side, center, width, digits, tucked);
    const full = width * 0.96;
    const offset = tucked ? width * 0.045 : gap;
    const slot = tucked ? full - 2 * offset : digits;
    this.opening = null;
    if (this.state === 'firing') {
      this.opening = { center, offset, digits: slot, full };
      return;
    }
    this.print(layout, center - offset, slot);
  }

  /** Let the stencil grow into the space left by the departing molars. */
  private spread(layout: Layout) {
    const box = this.opening;
    if (!box) return;
    const t = this.steps.clearance;
    this.print(
      layout,
      box.center - (1 - t) * box.offset,
      box.digits + (box.full - box.digits) * t,
    );
    if (t === 1) this.opening = null;
  }

  private print(layout: Layout, x: number, width: number) {
    const h = this.cap.faceHeight;
    const stretch = this.state === 'charging' ? 1 : 1.28;
    fitWord(
      this.caption,
      x,
      h * 0.704,
      width,
      h * 0.39,
      layout.board.density,
      stretch,
    );
    this.caption.scale.y *= Math.min(stretch, (h * 0.39) / this.caption.height);
  }

  /** Return the room to leave to the right of the caption. */
  private charge(
    layout: Layout,
    side: Side | null,
    center: number,
    width: number,
    digits: number,
    tucked: boolean,
  ) {
    const h = this.cap.faceHeight;
    const gap = Math.max(h * 0.05, 3);
    const space = tucked
      ? Math.min(layout.pads.S.w * 0.25, h * 0.86)
      : width * 0.94 - digits - gap;
    const pitch = Math.max(
      1,
      Math.min(h * 0.232, space / (SPECIAL_TEETH + 0.4)),
    );
    const strip = pitch * (SPECIAL_TEETH + 0.4);
    const mid = h * 0.704;
    const amount = this.state === 'firing' ? null : this.amount;
    this.steps.setCharge(
      amount,
      side,
      tucked ? this.baseX : center + (digits + gap) / 2,
      tucked ? h * 0.79 : mid,
      pitch,
      this.cost,
    );
    return (strip + gap) / 2;
  }
}
