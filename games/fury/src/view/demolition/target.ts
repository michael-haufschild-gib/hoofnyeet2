import { Container } from 'pixi.js';
import { demolitionSeam } from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { Demolition, DemolitionTarget } from '../../sim/types/demolition';
import type { FuryEvent } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { ScrapClang } from './clang';
import { ToyRescue } from './evacuation';
import { LooseFittings } from './fittings';
import { ScrapShower } from './flights';
import { BreakingShell, type ScrapCell } from './panels';
import { LastLaugh } from './payoff';

// The shuttle nose and round props curve away below their widest point.
// Plant each shoe inside the painted rim, including the bent panel art.
const CONTACT: Record<
  DemolitionTarget,
  readonly [inset: number, height: number]
> = {
  trabant: [8, 64],
  challenger: [9, 94],
  orphanage: [14, 78],
  box: [19, 58],
  binder: [11, 72],
  moon: [14, 104],
  planet: [18, 105],
  cabinet: [8, 70],
};

/** A single demolition target at floor centre. The arena supplies both kickers and the clock. */
export class ScrapTarget {
  readonly view = new Container({ label: 'scrap target' });
  private readonly seam;
  private readonly inset;
  readonly height;
  private readonly body;
  private readonly fittings;
  private readonly spray;
  private readonly left = new ScrapClang(-1);
  private readonly right = new ScrapClang(1);
  private readonly seats;
  private readonly payoff;

  constructor(art: Pick<FuryArt, 'scrap'>, round: Readonly<Demolition>) {
    const { target, lap } = round;
    const sheet = [
      art.scrap(target, 0),
      art.scrap(target, 1),
      art.scrap(target, 2),
      art.scrap(target, 3),
      art.scrap(target, 4),
      art.scrap(target, 5),
    ] as const;
    const cell: ScrapCell = (index) => sheet[index];
    this.seam = demolitionSeam(round);
    [this.inset, this.height] = CONTACT[target];
    this.body = new BreakingShell(target, cell);
    this.fittings = new LooseFittings(target, cell, lap, this.body);
    this.spray = new ScrapShower(cell, target, lap, this.height);
    this.seats = target === 'orphanage' ? new ToyRescue(cell, lap) : null;
    this.payoff =
      target === 'orphanage' ? null : new LastLaugh(target, cell, lap);
    this.view.addChild(
      this.body.shadow,
      this.body.view,
      this.fittings.view,
      this.spray.view,
      this.left.view,
      this.right.view,
    );
    if (this.seats) this.view.addChild(this.seats.view);
    if (this.payoff) this.view.addChild(this.payoff.view);
    this.pose(0);
  }

  /** Horizontal reach of a shoe from either side, including the yielding joint. */
  get edge() {
    return this.body.edge;
  }

  /** Shoetip position shared with the chip emitter, in floor units from centre. */
  get contact() {
    return this.edge - this.inset;
  }

  /** Take kicks in event order. The state's damage already includes both hooves. */
  hit(tick: number, ev: Extract<FuryEvent, { type: 'kick' }>) {
    const dent = ev.demolition;
    if (!dent) return;
    const time = tick * STEP;
    const hard = ev.grade === 'perfect';
    const bend = dent.damage / this.seam;
    const step = dent.reaction === 'dent' ? 0 : Math.floor(bend);
    this.body.hit(time, ev.side, hard, bend);
    this.body.pose(time);
    this.spray.hit(time, ev.side * this.contact, step, hard);
    const spark = ev.side === -1 ? this.left : this.right;
    spark.hit(tick, hard, step > 0);
    if (!step) return;
    this.fittings.release(step, time, ev.side, this.body);
    this.seats?.release(step, time);
    if (dent.reaction === 'finish') this.payoff?.release(time, ev.side);
  }

  /** Absolute ticks since the crossing, including the time after the stopwatch stops. */
  pose(elapsedTicks: number) {
    const time = elapsedTicks * STEP;
    this.body.pose(time);
    this.fittings.pose(time, this.body);
    this.seats?.pose(time, this.body);
    this.spray.pose(time);
    this.left.pose(elapsedTicks, this.contact, this.height);
    this.right.pose(elapsedTicks, this.contact, this.height);
    this.payoff?.pose(time);
  }

  /** Destroy local cuts, keeping the shared page and its six cells with FuryArt. */
  dispose() {
    if (!this.view.destroyed)
      this.view.destroy({ children: true, context: true });
  }
}
