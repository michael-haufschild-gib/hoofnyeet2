import { Container, Graphics } from 'pixi.js';
import { TRICKS, trickAfter } from '../sim/gear/tricks';
import { rampage } from '../sim/combat/slay';
import type { FuryState, Side } from '../sim/types/types';
import { SideHint } from './controls/hint';
import { inkLabel } from './controls/keycap';
import type { Layout } from './stage';

const TINT: Record<Side, number> = { [-1]: 0xe8364f, 1: 0x2ab7a9 };

function hint() {
  const word = inkLabel('', 26);
  word.tint = 0xfff2a8;
  return new SideHint(word);
}

/** Fold up to eight taps after a leading bit. A full tape can change in place. */
function pattern(tape: readonly Side[]) {
  let code = 1;
  for (const side of tape) code = code * 2 + (side > 0 ? 1 : 0);
  return code;
}

/**
 * The trick tape: one arrow under the pony for every PERFECT kick in a row.
 * The next finisher shows directly above the key which would set it off.
 */
export class TapeView {
  readonly view = new Container();
  private readonly pips: Graphics[] = [];
  private readonly hints = { [-1]: hint(), 1: hint() };
  private code = 0;
  private layout: Layout | null = null;
  private count = 0;
  private bump = 0;

  constructor() {
    this.view.addChild(this.hints[-1].view, this.hints[1].view);
  }

  private drawPips(tape: readonly Side[], layout: Layout, span: number) {
    const { cx, ground, ui } = layout;
    const pitch = Math.min(21 * ui, span / tape.length);
    const gap = layout.pads.L.y - ground;
    const y = ground + Math.min(gap * 0.5, 36 * ui);
    const left = cx - ((tape.length - 1) * pitch) / 2;
    for (
      let index = 0;
      index < Math.max(tape.length, this.pips.length);
      index++
    ) {
      const side = tape[index];
      let pip = this.pips[index];
      if (!side) {
        if (pip) pip.visible = false;
        continue;
      }
      if (!pip) {
        pip = this.view.addChild(
          new Graphics()
            .poly([10, 0, -7, -10, -7, 10])
            .fill(0xffffff)
            .stroke({ color: 0x1c0a14, width: 3.4, join: 'round' }),
        );
        this.pips.push(pip);
      }
      const newest = index === tape.length - 1;
      const r = Math.min(
        gap * 0.37,
        pitch * (newest ? 0.36 + this.bump * 0.14 : 0.36),
      );
      pip.visible = true;
      pip.position.set(left + index * pitch, y);
      pip.scale.set((side * r) / 10, r / 10);
      pip.tint = TINT[side];
    }
  }

  private layHint(s: FuryState, side: Side, layout: Layout) {
    const cue = this.hints[side];
    const trick = trickAfter(s.tape, side);
    cue.view.visible = trick !== null;
    if (!trick) return;
    cue.set(TRICKS[trick].name, side);
    const { ui, ground, pads, portrait } = layout;
    const pad = side === -1 ? pads.L : pads.R;
    const gap = pad.y - ground;
    const h = Math.min(gap - 2, (portrait ? 26 : 22) * ui);
    const y = pad.y - Math.min((h + 2) * 0.9, gap / 2);
    cue.fit(pad.x + pad.w / 2, y, pad.w - 8 * ui, h, layout.board.density);
  }

  /** A steady tape needs neither fresh trick searches nor fresh geometry. */
  update(s: FuryState, layout: Layout, dt: number) {
    const fighting = s.phase === 'wave' || s.phase === 'boss';
    this.view.visible = fighting && !!s.tape.length && !rampage(s);
    if (!this.view.visible) {
      this.count = 0;
      return;
    }
    if (s.tape.length > this.count) this.bump = 1;
    this.count = s.tape.length;
    const code = pattern(s.tape);
    if (this.code !== code || this.layout !== layout) {
      this.code = code;
      this.layout = layout;
      this.layHint(s, -1, layout);
      this.layHint(s, 1, layout);
    } else if (!this.bump) return;
    this.bump = Math.max(0, this.bump - dt * 6);
    const { portrait, pads, ui } = layout;
    this.drawPips(
      s.tape,
      layout,
      portrait ? layout.width * 0.75 : pads.S.w - 8 * ui,
    );
  }
}
