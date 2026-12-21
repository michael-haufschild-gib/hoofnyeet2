import { Container, Graphics } from 'pixi.js';
import { TRICKS, trickAfter } from '../sim/gear/tricks';
import { rampage } from '../sim/combat/slay';
import { STRIKE } from '../sim/tuning';
import type { FuryState, Side } from '../sim/types/types';
import { SideHint } from './controls/hint';
import { inkLabel } from './controls/keycap';
import type { Layout } from './stage';

const TINT: Record<Side, number> = { [-1]: 0xed2947, 1: 0x08b8a9 };
const INK = 0x210e21;

function enamel() {
  return new Graphics()
    .moveTo(-10, 5)
    .lineTo(-10, -5)
    .quadraticCurveTo(-10, -10, -5, -10)
    .lineTo(4, -10)
    .lineTo(10, -4)
    .lineTo(10, 5)
    .quadraticCurveTo(10, 10, 5, 10)
    .lineTo(-5, 10)
    .quadraticCurveTo(-10, 10, -10, 5)
    .fill(0xffffff)
    .stroke({ color: INK, width: 2.8, join: 'round' })
    .moveTo(-9, 3)
    .quadraticCurveTo(0, 8, 9, 3)
    .quadraticCurveTo(9, 9, 6, 9)
    .lineTo(-5, 9)
    .quadraticCurveTo(-9, 9, -9, 3)
    .fill({ color: INK, alpha: 0.35 });
}

function chevron() {
  return new Graphics()
    .moveTo(-6.5, -7.5)
    .lineTo(2, -7.5)
    .stroke({ color: 0xffffff, alpha: 0.74, width: 2, cap: 'round' })
    .poly([-5, -5.5, 0.5, -5.5, 6, 0, 0.5, 5.5, -5, 5.5, 0, 0])
    .fill(0xfffbe0)
    .stroke({ color: INK, width: 1.5, join: 'round' });
}

/** All eight impressions share two paths. Only the enamel changes colour. */
class KickStamp extends Container {
  private readonly cap: Graphics;
  private readonly arrow: Graphics;

  constructor(first: KickStamp | undefined) {
    super();
    this.cap = this.addChild(first?.cap.clone() ?? enamel());
    this.arrow = this.addChild(first?.arrow.clone() ?? chevron());
  }

  drop(side: Side, x: number, y: number, size: number, lift: number) {
    this.visible = true;
    this.cap.tint = TINT[side];
    this.scale.set((side * size) / 23, size / 23);
    this.position.set(x, y - lift * size * 0.22);
    this.rotation = side * lift * 0.18;
  }
}

/** A strip of torn tape points to the key that finishes the trick. */
function hint(side: Side) {
  const word = inkLabel('', 26);
  word.tint = 0xffed9c;
  word.style.stroke = { color: INK, width: 2, join: 'round' };
  const cue = new SideHint(word);
  const strip = new Graphics()
    .poly([-0.5, -0.46, 0.43, -0.5, 0.5, 0, 0.43, 0.5, -0.5, 0.47, -0.46, 0])
    .fill(INK)
    .poly([
      -0.48, -0.38, -0.44, -0.38, -0.41, 0, -0.44, 0.38, -0.48, 0.38, -0.45, 0,
    ])
    .fill(TINT[side]);
  cue.view.addChildAt(strip, 0);
  return { cue, strip };
}

/** Fold up to eight taps after a leading bit. A full tape can change in place. */
function pattern(tape: readonly Side[]) {
  let code = 1;
  for (const side of tape) code = code * 2 + (side > 0 ? 1 : 0);
  return code;
}

function tapeFloor({ roof, sky, ground }: Layout) {
  return roof ? Math.max(ground, sky.bout.bottom) : ground;
}

/**
 * The trick tape: one stamp under the pony for every PERFECT kick in a row.
 * The next finisher shows directly above the key which would set it off.
 */
export class TapeView {
  readonly view = new Container();
  private readonly pips: KickStamp[] = [];
  private readonly hints = { [-1]: hint(-1), 1: hint(1) };
  private code = 0;
  private sky: Layout['sky'] | null = null;
  private lift = 0;

  constructor() {
    this.view.addChild(this.hints[-1].cue.view, this.hints[1].cue.view);
  }

  private drawPips(tape: readonly Side[], layout: Layout) {
    const { cx, ui, portrait, pads } = layout;
    const ground = tapeFloor(layout);
    // Wide stages share this strip with the two floor marks.
    const between = Math.max(94, 2 * (STRIKE - 16) * layout.zoom);
    const span = portrait
      ? layout.width * 0.75
      : Math.min(pads.S.w - 8 * ui, between);
    const pitch = Math.min(23.5 * ui, span / tape.length);
    const gap = pads.L.y - ground;
    const size = Math.min(pitch - 1, gap * (portrait ? 0.41 : 0.8));
    const y = ground + Math.min(gap * (portrait ? 0.34 : 0.47), 39 * ui);
    let x = cx - ((tape.length - 1) * pitch) / 2;
    while (this.pips.length < tape.length)
      this.pips.push(this.view.addChild(new KickStamp(this.pips[0])));
    let i = 0;
    for (const pip of this.pips) {
      const side = tape[i++];
      const lift = i === tape.length ? this.lift : 0;
      if (side) pip.drop(side, x, y, size, lift);
      else pip.visible = false;
      x += pitch;
    }
  }

  private layHint(s: FuryState, side: Side, layout: Layout) {
    const { cue, strip } = this.hints[side];
    const trick = trickAfter(s.tape, side);
    cue.view.visible = trick !== null;
    if (!trick) return;
    const { ui, pads, portrait } = layout;
    const ground = tapeFloor(layout);
    const pad = side === -1 ? pads.L : pads.R;
    const compact = trick === 'riverdance' && pad.w < 118;
    cue.set(compact ? 'RIVERDANCE' : TRICKS[trick].name, side);
    const gap = pad.y - ground;
    const h = portrait ? Math.min(gap * 0.42, 27 * ui) : Math.min(gap, 24 * ui);
    const y = pad.y - Math.min(h * 0.9, gap * (portrait ? 0.25 : 0.54));
    const w = cue.fit(
      pad.x + pad.w / 2,
      y,
      pad.w * 0.8,
      h,
      layout.board.density,
      pad.w < 192 ? 1.22 : 1.08,
    );
    strip.scale.set(side * w * 1.23, h);
  }

  /** A steady tape needs neither fresh trick searches nor fresh geometry. */
  update(s: FuryState, layout: Layout, dt: number) {
    const fighting = s.phase === 'wave' || s.phase === 'boss';
    this.view.visible = fighting && !!s.tape.length && !rampage(s);
    if (!this.view.visible) {
      this.code = 0;
      if (this.sky && !fighting && s.phase !== 'lull') {
        this.hints[-1].cue.retire();
        this.hints[1].cue.retire();
        this.sky = null;
      }
      return;
    }
    const code = pattern(s.tape);
    if (this.code !== code) this.lift = 1;
    if (this.code !== code || this.sky !== layout.sky) {
      this.code = code;
      this.sky = layout.sky;
      this.layHint(s, -1, layout);
      this.layHint(s, 1, layout);
    } else if (!this.lift) return;
    this.lift = Math.max(0, this.lift - dt * 6);
    this.drawPips(s.tape, layout);
  }
}
