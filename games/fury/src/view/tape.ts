import { Container, Graphics } from 'pixi.js';
import { TRICKS, trickAfter } from '../sim/gear/tricks';
import { rampage } from '../sim/combat/slay';
import type { FuryState, Side } from '../sim/types/types';
import { fitWord, inkLabel } from './controls/keycap';
import type { Layout } from './stage';

const TINT: Record<Side, number> = { [-1]: 0xe8364f, 1: 0x2ab7a9 };

/**
 * The trick tape: one arrow under the pony for every PERFECT kick in a row.
 * The next finisher shows directly above the key which would set it off.
 */
export class TapeView {
  readonly view = new Container();
  private readonly pips = new Graphics();
  private readonly hints = { [-1]: inkLabel('', 26), 1: inkLabel('', 26) };
  private count = 0;
  private bump = 0;

  constructor() {
    this.hints[-1].tint = this.hints[1].tint = 0xfff2a8;
    this.view.addChild(this.pips, this.hints[-1], this.hints[1]);
  }

  private drawPips(tape: readonly Side[], layout: Layout, span: number) {
    const { cx, ground, ui } = layout;
    const pitch = Math.min(21 * ui, span / Math.max(1, tape.length));
    const gap = layout.pads.L.y - ground;
    const y = ground + Math.min(gap * 0.5, 36 * ui);
    const left = cx - ((tape.length - 1) * pitch) / 2;
    tape.forEach((side, index) => {
      const newest = index === tape.length - 1;
      const r = Math.min(
        gap * 0.37,
        pitch * (newest ? 0.36 + this.bump * 0.14 : 0.36),
      );
      const x = left + index * pitch;
      this.pips
        .poly([
          x + side * r,
          y,
          x - side * r * 0.7,
          y - r,
          x - side * r * 0.7,
          y + r,
        ])
        .fill(TINT[side])
        .stroke({ color: 0x1c0a14, width: 2.5 * ui, join: 'round' });
    });
  }

  private layHint(s: FuryState, side: Side, layout: Layout) {
    const text = this.hints[side];
    const trick = trickAfter(s.tape, side);
    text.visible = trick !== null;
    if (!trick) return;
    const name = TRICKS[trick].name;
    text.text = side === -1 ? '\u25C0 ' + name : name + ' \u25B6';
    const { ui, ground, pads, portrait } = layout;
    const pad = side === -1 ? pads.L : pads.R;
    const gap = pad.y - ground;
    const h = Math.min(gap - 2, (portrait ? 26 : 22) * ui);
    const y = pad.y - Math.min((h + 2) * 0.9, gap / 2);
    fitWord(
      text,
      pad.x + pad.w / 2,
      y,
      pad.w - 8 * ui,
      h,
      layout.board.density,
    );
  }

  /** Redraws the tape for this frame. */
  update(s: FuryState, layout: Layout, dt: number) {
    const fighting = s.phase === 'wave' || s.phase === 'boss';
    this.view.visible = fighting && !rampage(s);
    if (!this.view.visible) return;
    if (s.tape.length > this.count) this.bump = 1;
    this.count = s.tape.length;
    this.bump = Math.max(0, this.bump - dt * 6);
    this.pips.clear();
    const { portrait, pads, ui } = layout;
    this.drawPips(
      s.tape,
      layout,
      portrait ? layout.width * 0.75 : pads.S.w - 8 * ui,
    );
    this.layHint(s, -1, layout);
    this.layHint(s, 1, layout);
  }
}
