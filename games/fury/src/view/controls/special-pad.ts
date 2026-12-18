import { Graphics, Sprite, type Text } from 'pixi.js';
import { SPECIALS } from '../../content/specials';
import {
  nextSpecial,
  specialCharge,
  specialReady,
} from '../../sim/combat/charge';
import { SPECIAL_COST, type SpecialId } from '../../sim/types/special';
import type { FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { Layout } from '../stage';
import { fitWord, Keycap, inkLabel } from './keycap';

const COLORS = {
  charging: 0x663a9c,
  saved: 0x663a9c,
  ready: 0xffb526,
  firing: 0xe8872b,
};

type State = keyof typeof COLORS;

function keyState(s: FuryState, amount: number): State {
  if (s.meter.special) return 'firing';
  if (specialReady(s)) return 'ready';
  return amount === SPECIAL_COST ? 'saved' : 'charging';
}

/** Five notches on the middle key fill one per connected kick. */
export class SpecialPad {
  private readonly cap = new Keycap();
  readonly view = this.cap.view;
  private readonly title = inkLabel('SPECIAL', 50);
  private readonly captions = new Map<'move' | number, Text>();
  private caption = inkLabel('', 30);
  private readonly icon = new Sprite();
  private readonly steps = new Graphics();
  private readonly art: FuryArt;
  private move: SpecialId | null = null;
  private amount = -1;
  private state: State = 'charging';
  private lift = 0;

  constructor(art: FuryArt) {
    this.art = art;
    this.icon.anchor.set(0.5);
    this.cap.top.addChild(this.steps, this.icon, this.title, this.caption);
  }

  /** A spent move stays on the pad until its last hit lands. */
  update(s: FuryState, layout: Layout, dt: number) {
    const current = s.meter.special;
    const move = current?.id ?? nextSpecial(s);
    const amount = specialCharge(s);
    const state = keyState(s, amount);
    if (state === 'firing' && this.state !== state) this.cap.press();
    const changed = this.cap.lay(layout.pads.S, COLORS[state], dt);
    if (state === 'ready' && this.state !== state) this.lift = 1;
    else if (amount > this.amount && this.amount >= 0) this.lift = 0.42;
    if (
      changed ||
      move !== this.move ||
      amount !== this.amount ||
      state !== this.state
    ) {
      this.move = move;
      this.amount = amount;
      this.state = state;
      this.paint(layout, move);
    }
    this.lift = Math.max(0, this.lift - dt * 3.6);
    const pop = Math.sin(this.lift * Math.PI);
    this.icon.y = this.cap.faceHeight * (0.5 - pop * 0.13);
    this.icon.rotation = -0.12 + pop * 0.32;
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

  private paint(layout: Layout, id: SpecialId) {
    const { w } = layout.pads.S;
    const h = this.cap.faceHeight;
    this.icon.texture = this.art.stunt(id);
    const icon = Math.min(w * 0.29, h * 0.94);
    const slim = h < 59 && w > h * 3.55;
    const start = (w - Math.min(w * 0.91, icon + h * (slim ? 3.55 : 2.65))) / 2;
    const width = w - start * 2 - icon;
    this.icon.setSize(icon);
    this.icon.x = start + icon * 0.49;
    const center = start + icon + width * 0.5;
    const titled = this.state !== 'charging';
    this.useCaption(titled);
    const name = this.state === 'saved' ? 'BANKED' : SPECIALS[id].name + '!';
    const count = this.amount + ' / ' + SPECIAL_COST;
    this.caption.text = titled ? name : count + (slim ? '' : ' KICKS');
    this.caption.tint = titled ? 0xffffff : 0xffdf83;
    this.title.tint = this.state === 'ready' ? 0xfff5cb : 0xffffff;
    this.layType(center, width, h, slim, titled, layout.board.density);
  }

  private layType(
    center: number,
    width: number,
    h: number,
    slim: boolean,
    titled: boolean,
    density: number,
  ) {
    this.steps.clear();
    if (slim && !titled) {
      fitWord(
        this.title,
        center - width * 0.145,
        h * 0.42,
        width * 0.68,
        h * 0.66,
        density,
      );
      fitWord(
        this.caption,
        center + width * 0.35,
        h * 0.42,
        width * 0.27,
        h * 0.5,
        density,
      );
      this.drawCharge(center, h, width);
      return;
    }
    fitWord(this.title, center, h * 0.335, width * 0.96, h * 0.48, density);
    fitWord(
      this.caption,
      center,
      h * (titled ? 0.72 : 0.655),
      width * 0.96,
      h * (titled ? 0.39 : 0.29),
      density,
    );
    if (!titled) this.drawCharge(center, h, width);
  }

  private drawCharge(cx: number, h: number, width: number) {
    const pitch = Math.min(h * 0.56, width * 0.18);
    const l = Math.max(2.5, h * 0.072);
    for (let i = 0; i < SPECIAL_COST; i += 1) {
      const x = cx + (i - SPECIAL_COST / 2) * pitch;
      this.steps
        .roundRect(x + pitch * 0.06, h * 0.81, pitch * 0.88, l, l * 0.45)
        .fill(i < this.amount ? 0xffda44 : 0x29163c)
        .stroke({ color: 0x211020, width: Math.min(2, l * 0.26) });
    }
  }
}
