import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { LOCAL_POWER, powerFor } from '../../local-power';
import { demolitionPads, type PadBox } from '../../controls';
import {
  DEMOLITION_LIMIT,
  demolitionResult,
  demolitionSeam,
  demolitionDouble,
} from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { Demolition, DemolitionTarget } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { fitWord, Keycap } from '../controls/keycap';
import { ringLettering } from '../controls/print';
import type { Layout } from '../stage';
import { PrizeWatch } from './watch';

/** Null opens an empty leaderboard. Free Play never competes with saved times. */
export type ScrapRecord = number | null | 'free';

const LOTS: Record<DemolitionTarget, string> = {
  trabant: 'TRABANT 601 DE LUXE',
  challenger: 'CHALLENGER',
  orphanage: 'TOY ORPHANAGE',
  box: 'HOPES & DREAMS',
  binder: 'EPSTEIN FILES',
  moon: 'PORCELAIN MOON',
  planet: 'WIND-UP PLANET',
  cabinet: 'HOOF & YEET',
};
const GOLD = 0xffcc36;
const INK = 0x210f24;
const PAPER = 0xfff5cd;

function lettering(label: string, text: string, size: number, tint: number) {
  const type = ringLettering(size);
  type.text = text;
  type.label = label;
  type.tint = tint;
  return type;
}

class Pedal {
  readonly key;
  private readonly name;
  private readonly bonus;
  private readonly side;
  constructor(side: Side) {
    this.side = side;
    const name = side === -1 ? 'HOOF' : 'YEET';
    this.key = new Keycap(side);
    this.key.view.label = name;
    this.name = lettering('boot', name, 48, 0xffffff);
    this.bonus = lettering(name + ' double', '×2', 36, GOLD);
    this.bonus.rotation = side * 0.12;
    this.key.top.addChild(this.name, this.bonus);
  }

  retire() {
    this.key.view.visible = false;
    this.bonus.visible = false;
  }

  draw(
    box: PadBox,
    dt: number,
    density: number,
    live: boolean,
    preview: boolean,
  ) {
    const west = this.side === -1;
    this.bonus.visible = live;
    if (!this.key.lay(box, west ? 0xed2947 : 0x08b8a9, dt, preview)) return;
    const w = box.w;
    const h = this.key.faceHeight;
    if (h > w * 0.44) {
      fitWord(this.name, w * 0.5, h * 0.56, w * 0.67, h * 0.39, density);
      fitWord(this.bonus, w * 0.5, h * 0.227, w * 0.31, h * 0.21, density);
      return;
    }
    fitWord(
      this.name,
      w * (west ? 0.465 : 0.535),
      h * 0.49,
      w * 0.49,
      h * 0.71,
      density,
    );
    fitWord(
      this.bonus,
      w * (west ? 0.82 : 0.18),
      h * 0.43,
      w * 0.155,
      h * 0.48,
      density,
    );
  }
}

function watch(ticks: number) {
  return (ticks * STEP).toFixed(3);
}

function callout(mode: ReturnType<typeof demolitionResult>, faster: boolean) {
  if (mode === 'playing') return 'SMASH IN ' + DEMOLITION_LIMIT * STEP + 'S';
  if (mode === 'timeout') return 'TIME UP!';
  return faster ? 'NEW BEST!' : 'TOTALLED!';
}

function ticket(plate: Graphics, w: number, h: number) {
  const edge = h * 0.052;
  const gap = h * 0.13;
  plate
    .clear()
    .roundRect(0, 0, w, h, gap)
    .fill(0x56243d)
    .stroke({ width: edge * 1.32, color: INK })
    .roundRect(edge, edge, w - edge * 2, h - edge * 2, gap * 0.78)
    .fill(0x29142e)
    .stroke({ width: edge * 0.66, color: GOLD })
    .moveTo(w * 0.568, h * 0.15)
    .lineTo(w * 0.568, h * 0.76)
    .stroke({ width: edge * 0.5, color: 0xae6956 });
  for (const x of [edge * 2.15, w - edge * 2.15]) {
    plate
      .circle(x, h * 0.465, edge * 0.69)
      .fill(0xffefa0)
      .stroke({ width: edge * 0.26, color: INK })
      .moveTo(x - edge * 0.42, h * 0.465)
      .lineTo(x + edge * 0.42, h * 0.465)
      .stroke({ width: edge * 0.32, color: 0x9e5143 });
  }
}

/** Scoreboard, seam progress and two live keys. The old record is captured before this round banks. */
export class ScrapBoard {
  readonly view = new Container({ label: 'bonus overlay' });
  private readonly header = new Container({ label: 'demolition board' });
  private readonly plate = new Graphics();
  private readonly bolts = new Graphics();
  private readonly lot;
  private readonly call = lettering('call', 'BONUS', 32, GOLD);
  private readonly elapsed = lettering('elapsed', '00.000', 46, 0xffffff);
  private readonly record = lettering('record', '', 28, PAPER);
  readonly prize;
  private readonly pedals = { [-1]: new Pedal(-1), 1: new Pedal(1) };
  private readonly previous;
  private readonly round;
  private last?: Layout;
  private pads?: ReturnType<typeof demolitionPads>;
  private height = 0;
  private width = 0;
  private damage = -1;
  private mode: ReturnType<typeof demolitionResult> | null = null;

  constructor(
    round: Readonly<Demolition>,
    previous: ScrapRecord,
    art: FuryArt,
  ) {
    this.round = round;
    this.previous = previous;
    this.prize = new PrizeWatch(art);
    const serial = round.lap ? ' #' + (round.lap + 1) : '';
    this.lot = lettering('lot', LOTS[round.target] + serial, 38, PAPER);
    this.header.addChild(
      this.plate,
      this.bolts,
      this.lot,
      this.call,
      this.elapsed,
      this.record,
    );
    this.view.addChild(
      this.header,
      this.pedals[-1].key.view,
      this.pedals[1].key.view,
      this.prize.view,
    );
  }

  /** One result stamp, with a record only if this crossing can bank one. */
  get stamp() {
    return this.prize.crown.visible ? this.call.text : this.record.text;
  }

  get name() {
    return this.lot.text;
  }

  press(side: Side) {
    this.pedals[side].key.press();
  }

  private score(mode: ReturnType<typeof demolitionResult>) {
    const { ticks } = this.round;
    const best = this.previous;
    if (best === 'free' || (LOCAL_POWER && powerFor(this.round)?.unranked)) {
      this.call.text = callout(mode, false);
      this.record.text = best === 'free' ? 'FREE PLAY' : 'UNSAVED';
      return false;
    }
    const faster = mode === 'wrecked' && (best === null || ticks < best);
    const saved = faster ? ticks : best;
    this.call.text = callout(mode, faster);
    const empty = mode === 'timeout' ? 'NO RECORD' : 'SET A BEST';
    this.record.text = saved === null ? empty : 'BEST ' + watch(saved);
    return faster;
  }

  private legend(layout: Layout, top: number) {
    const mode = demolitionResult(this.round);
    if (this.mode === mode) return;
    this.mode = mode;
    const faster = this.score(mode);
    const { density } = layout.board;
    const w = this.width,
      h = this.height;
    fitWord(this.call, w * 0.3, h * 0.236, w * 0.465, h * 0.295, density);
    fitWord(this.lot, w * 0.3, h * 0.586, w * 0.48, h * 0.365, density);
    if (mode !== 'playing') {
      fitWord(this.record, w * 0.757, h * 0.445, w * 0.33, h * 0.5, density);
      this.pedals[-1].retire();
      this.pedals[1].retire();
      this.elapsed.text = watch(this.round.ticks);
      this.prize.present(layout, top, this.elapsed, mode === 'wrecked', faster);
      return;
    }
    fitWord(this.record, w * 0.757, h * 0.65, w * 0.33, h * 0.246, density);
    // Fit the longest possible reading once. The clock must never breathe as digits change.
    this.elapsed.text = '00.000';
    fitWord(this.elapsed, w * 0.757, h * 0.295, w * 0.33, h * 0.44, density);
  }

  private progress() {
    const damage = this.round.damage;
    if (this.damage === damage) return;
    this.damage = damage;
    const seam = demolitionSeam(this.round);
    const unit = this.width * 0.225;
    const y = this.height * 0.815;
    const h = this.height * 0.085;
    this.bolts.clear();
    for (let i = 0; i < 4; i++) {
      const x = this.width * 0.05 + i * unit;
      const w = unit * 0.954;
      const full = ease.linear(damage / seam - i);
      this.bolts.rect(x, y, w, h).fill(0x603641);
      if (full > 0)
        this.bolts.rect(x, y, w * full, h).fill(full === 1 ? GOLD : 0xff7848);
    }
  }

  fit(layout: Layout) {
    const { board, ui, cx, pads } = layout;
    this.last = layout;
    this.pads = demolitionPads(layout);
    this.width = Math.min(524 * ui, board.beforePause - board.left - 6);
    this.height = Math.min(
      99 * ui,
      Math.max(42, (pads.L.y - board.top) * 0.257),
    );
    this.header.x = Math.min(
      cx - this.width / 2,
      board.beforePause - this.width - 3,
    );
    this.header.y = board.top + 4;
    ticket(this.plate, this.width, this.height);
    this.mode = null;
    this.damage = -1;
    return this.header.y + this.height + 5;
  }

  draw(
    layout: Layout,
    dt: number,
    preview: readonly unknown[],
    top: number,
    age: number,
  ) {
    if (!this.pads || this.last !== layout) return;
    const { density } = layout.board;
    this.legend(layout, top);
    this.header.visible = this.round.ticks > 0 && this.mode === 'playing';
    this.progress();
    if (this.mode !== 'playing') {
      this.prize.pose(age, this.mode === 'wrecked');
      return;
    }
    this.elapsed.text = watch(this.round.ticks);
    this.pedals[-1].draw(
      this.pads.L,
      dt,
      density,
      this.round.ticks > 0 && demolitionDouble(this.round, -1),
      preview.includes('L'),
    );
    this.pedals[1].draw(
      this.pads.R,
      dt,
      density,
      this.round.ticks > 0 && demolitionDouble(this.round, 1),
      preview.includes('R'),
    );
  }
}
