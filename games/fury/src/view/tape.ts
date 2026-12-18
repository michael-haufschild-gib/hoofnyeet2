import { Container, Graphics, Text } from 'pixi.js';
import { TRICKS, trickAfter } from '../sim/gear/tricks';
import { rampage } from '../sim/combat/slay';
import { STRIKE } from '../sim/tuning';
import type { FuryState, Side } from '../sim/types/types';
import { uiScale } from './hud';
import { DISPLAY_FONT } from './popups';
import type { Layout } from './stage';

const TINT: Record<Side, number> = { [-1]: 0xe8364f, 1: 0x2ab7a9 };

function hint() {
  const text = new Text({
    text: '',
    style: {
      fontFamily: DISPLAY_FONT,
      fontSize: 30,
      fill: 0xffffff,
      stroke: { color: 0x1c0a14, width: 6, join: 'round' },
    },
  });
  text.anchor.set(0.5);
  text.tint = 0xfff2a8;
  return text;
}

/**
 * The trick tape: one arrow under the pony for every PERFECT kick in a row,
 * and under each strike mark the finisher one more would set off.
 */
export class TapeView {
  readonly view = new Container();
  private readonly pips = new Graphics();
  private readonly hints: Record<Side, Text> = { [-1]: hint(), 1: hint() };
  private count = 0;
  private bump = 0;

  constructor() {
    this.view.addChild(this.pips, this.hints[-1], this.hints[1]);
  }

  private drawPips(tape: readonly Side[], layout: Layout, ui: number) {
    const step = 22 * ui;
    const y = layout.ground + 16 * layout.zoom;
    const left = layout.cx - ((tape.length - 1) * step) / 2;
    tape.forEach((side, index) => {
      const newest = index === tape.length - 1;
      const r = 8 * ui * (newest ? 1 + this.bump * 0.9 : 1);
      const x = left + index * step;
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
        .stroke({ color: 0x1c0a14, width: 3 * ui, join: 'round' });
    });
  }

  private layHint(s: FuryState, side: Side, layout: Layout, time: number) {
    const text = this.hints[side];
    const trick = trickAfter(s.tape, side);
    text.visible = trick !== null;
    if (!trick) return;
    const name = TRICKS[trick].name;
    const label = side === -1 ? '\u25C0 ' + name : name + ' \u25B6';
    if (text.text !== label) text.text = label;
    const ui = uiScale(layout);
    const out = Math.max(STRIKE, text.width / 2 / layout.zoom + 8);
    text.scale.set(ui * 0.58);
    text.alpha = 0.75 + Math.sin(time * 10) * 0.25;
    text.position.set(
      layout.cx + side * out * layout.zoom,
      layout.ground + 34 * layout.zoom,
    );
  }

  /** Redraws the tape for this frame. */
  update(s: FuryState, layout: Layout, time: number, dt: number) {
    const fighting = s.phase === 'wave' || s.phase === 'boss';
    this.view.visible = fighting && !rampage(s);
    if (!this.view.visible) return;
    if (s.tape.length > this.count) this.bump = 1;
    this.count = s.tape.length;
    this.bump = Math.max(0, this.bump - dt * 6);
    this.pips.clear();
    this.drawPips(s.tape, layout, uiScale(layout));
    this.layHint(s, -1, layout, time);
    this.layHint(s, 1, layout, time);
  }
}
