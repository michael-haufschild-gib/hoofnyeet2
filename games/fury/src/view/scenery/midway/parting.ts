import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { KNOCKOUT_TIME } from '../../../sim/tuning';
import type { FuryState } from '../../../sim/types/types';
import type { Layout } from '../../controls/layout';
import { WashBreaker } from './breaker';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

/** One pair of breakers per camera. They remain on the same sides as the two prints trade places. */
export class PartedWash {
  readonly view = new Container({ label: 'parted wash' });
  readonly divers = new Container({ label: 'divers' });
  private readonly port;
  private readonly starboard;
  private readonly wreck;
  private readonly clap = {
    age: 0,
    slap: 0,
    close: 0,
    size: 0,
    offset: 0,
    mid: 0,
  };
  private drained = 0;

  constructor(picture: Texture, sheet: MidwaySheet, wreck: MidwayWreck) {
    this.wreck = wreck;
    this.port = new WashBreaker(this.view, this.divers, picture, sheet, -1);
    this.starboard = new WashBreaker(this.view, this.divers, picture, sheet, 1);
  }

  /** Preserve the machine's round hatch in the middle of the channel, including on tall phones. */
  fit(width: number, ground: number, lane: number, pan: number, span: number) {
    const door = width * 0.5 + pan + (881 / 1536 - 0.5) * span;
    const seal = (span * 82) / 1536 + width * 0.009;
    const least = width * 0.298;
    const most = width * 0.366;
    this.port.fit(
      width,
      ground,
      lane,
      Math.max(least, Math.min(most, door - seal)),
    );
    this.starboard.fit(
      width,
      ground,
      lane,
      Math.max(least, Math.min(most, width - door - seal)),
    );
  }

  /** Keep the performers on the low beach for the pick and the departure. */
  lastWash(s: FuryState, layout?: Layout) {
    const clap = this.clap;
    // An S throws prizes and a crown past both faces. Slap as the crown lands on the judge.
    const shower = s.rank === 'S';
    const age = s.time - s.since - KNOCKOUT_TIME;
    clap.age = Math.max(0, age - (shower ? 0.75 : 0));
    clap.slap = ease.smoothstep((clap.age - 0.12) / 0.548);
    this.drained = ease.smoothstep((clap.age - 1.028) / (shower ? 0.39 : 0.8));
    clap.close = clap.slap * (1 - this.drained);
    clap.size = 0;
    if (!layout || !clap.close) return;
    // Rank owns the sky and Buttercup owns the middle. Both palms meet in the right wing.
    const { sky, board, cx, lane } = layout;
    const top = Math.max(sky.bottom, board.bottom);
    const size = Math.min(
      0.4 * (board.right - cx - sky.gap),
      0.65 * (lane - top),
    );
    if (size <= 0) return;
    clap.size = size;
    clap.offset = sky.gap + 1.25 * size;
    clap.mid = (top + lane) * 0.5;
  }

  /** The drum reverses under load even on a perfect run without a special. Damage can set it off sooner. @hot */
  frame(seconds: number, fade: number) {
    const t = Math.max(0, seconds - fade);
    const wreck = seconds >= fade ? this.wreck.sample(seconds) : null;
    const open = Math.max(
      ease.smoothstep((t - 1.428) / 1.52),
      wreck?.entered ?? 0,
    );
    const rise = Math.max(
      ease.smoothstep((t - 1.121) / 2.13),
      wreck?.entered ?? 0,
    );
    const swell = 0.224 + 0.652 * rise + 0.062 * (wreck?.entered ?? 0);
    const rush = ease.smoothstep(rise / 0.48) * (1 - this.drained);
    const level = swell + (0.224 - swell) * this.drained;
    this.port.frame(t, level, rush, open, wreck?.left.pulse ?? 0, this.clap);
    this.starboard.frame(
      t,
      level,
      rush,
      open,
      wreck?.right.pulse ?? 0,
      this.clap,
    );
  }
}
