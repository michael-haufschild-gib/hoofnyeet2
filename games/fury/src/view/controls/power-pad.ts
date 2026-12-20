import { type Container, Graphics } from 'pixi.js';
import type { Json } from '../../../../../packages/core/src/index';
import type { FootCode } from '../../sim/types/footwork';
import type { FuryState } from '../../sim/types/types';
import { FOOTWORK_BILL } from '../../content/footwork';
import type { Layout } from '../stage';
import { fitWord, inkLabel, Keycap } from './keycap';
import { ringLettering } from './print';

/** A second down remains a real key of its own when a pair is recognized. */
export function previewPad(tap: Json) {
  if (tap === 'sDown') return 'S';
  return tap && typeof tap === 'object' && 'key' in tap ? tap.key : tap;
}

/** The pressed look starts as soon as a physical button is queued. */
export function previewingPad(
  taps: readonly Json[] | undefined,
  key: 'P' | 'S',
) {
  if (!taps) return false;
  for (const tap of taps) if (previewPad(tap) === key) return true;
  return false;
}

/** A sprung POWER key. The stamped name stays on the blue button, leaving the gold bank visible. */
export class PowerPad {
  private readonly cap = new Keycap();
  readonly view = this.cap.view;
  private readonly bolt = new Graphics()
    .poly([-16, -24, 9, -26, 0, -6, 18, -9, -10, 27, -5, 5, -21, 9])
    .fill(0xffbc13)
    .stroke({ color: 0x25102e, width: 6, join: 'round' })
    .poly([-14, -22, 5, -23, -6, -2, 12, -5, -5, 14, 0, 1, -17, 5])
    .fill(0xfff589)
    .poly([-13, -21, 0, -21, -12, -16])
    .fill(0xffffff);
  private readonly splinters = new Graphics()
    .poly([-27, -21, -25, -10, -40, -17])
    .poly([-27, 13, -23, 18, -38, 25])
    .poly([17, 7, 25, 9, 16, 19])
    .fill(0xffe13c)
    .stroke({ color: 0x25102e, width: 3, join: 'round' });
  private readonly title = inkLabel('POWER', 56);
  private readonly credit = ringLettering(30);
  private score: FootCode | undefined;
  private last = -1;
  private recoil = 0;

  constructor(parent: Container, before: Container) {
    parent.addChildAt(this.view, parent.getChildIndex(before));
    this.view.label = 'power key';
    this.credit.tint = 0xffed78;
    this.cap.top.addChild(this.bolt, this.splinters, this.title, this.credit);
  }

  private print(layout: Layout, code: FootCode | undefined) {
    this.score = code;
    const { w } = layout.pads.P;
    const h = this.cap.faceHeight;
    const density = layout.board.density;
    const icon = Math.min(h * 0.76, w * 0.255);
    const x = icon * 0.65 + w * 0.033;
    this.bolt.position.set(x, h * 0.49);
    this.bolt.scale.set(icon / 54);
    this.splinters.position.copyFrom(this.bolt.position);
    const center = (w + x + icon * 0.41) * 0.5;
    const width = (w - center) * 1.82;
    fitWord(
      this.title,
      center,
      h * (code ? 0.307 : 0.48),
      width,
      h * (code ? 0.48 : 0.67),
      density,
    );
    this.credit.visible = !!code;
    if (!code) return;
    this.credit.text = FOOTWORK_BILL[code].name.toUpperCase();
    fitWord(this.credit, center, h * 0.688, width, h * 0.35, density);
  }

  private press(s: FuryState) {
    const tape = s.footwork;
    if (!tape) return;
    for (let i = tape.length - 1; i >= 0; i--) {
      const press = tape[i];
      if (!press || s.step - press.tick > 10 || press.tick <= this.last) return;
      if (press.key !== 'P') continue;
      this.last = press.tick;
      this.cap.press();
      this.recoil = 1;
      return;
    }
  }

  /** Reuse the same bolt and splinters every time a real edge arrives. */
  update(s: FuryState, layout: Layout, dt: number, pending: boolean) {
    this.view.visible = layout.pads.P.w > 0;
    if (!this.view.visible) return;
    if (s.step < this.last) this.last = -1;
    this.press(s);
    const code = s.meter.special?.footwork?.code;
    if (
      this.cap.lay(layout.pads.P, code ? 0x184cbe : 0x3261e6, dt, pending) ||
      this.score !== code
    )
      this.print(layout, code);
    const lift = pending ? 1 : this.recoil;
    this.bolt.rotation = -0.09 + lift * 0.24;
    this.splinters.visible = lift > 0;
    this.splinters.scale.set(this.bolt.scale.x * (1.4 - lift * 0.44));
    this.splinters.alpha = lift;
    this.recoil = Math.max(0, this.recoil - dt * 5);
  }
}
