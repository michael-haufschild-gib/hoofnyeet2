import { Container } from 'pixi.js';
import { demolitionSeam } from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { Demolition } from '../../sim/types/demolition';
import type { FuryEvent } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { ShuttleBay } from './cargo';
import { ScrapClang } from './clang';
import { ToyRescue } from './evacuation';
import { LooseFittings } from './fittings';
import { ScrapShower } from './flights';
import { BreakingShell, type ScrapCell } from './panels';
import { LastLaugh } from './payoff';
import { ScrapVault } from './vault';

/** A single demolition target at floor centre. The same shoe marks feed the rig, the splinters and the sparks. */
export class ScrapTarget {
  readonly view = new Container({ label: 'scrap target' });
  private readonly seam;
  readonly vault;
  private readonly body;
  private readonly fittings;
  private readonly spray;
  private readonly left = new ScrapClang(-1);
  private readonly right = new ScrapClang(1);
  private readonly seats;
  private readonly payoff;

  constructor(
    art: Pick<FuryArt, 'scrap'>,
    round: Readonly<Demolition>,
    reduced = false,
  ) {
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
    this.body = new BreakingShell(target, cell);
    this.vault = new ScrapVault(round, this.body.reach);
    this.fittings = new LooseFittings(target, cell, lap, this.body, reduced);
    this.spray = new ScrapShower(cell, target, lap);
    this.seats = target === 'orphanage' ? new ToyRescue(cell, lap) : null;
    const bay =
      target === 'challenger'
        ? new ShuttleBay(cell, this.body, round, reduced)
        : null;
    this.payoff =
      target === 'orphanage' ? null : new LastLaugh(target, cell, lap, bay);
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
    // A door gives at the floor. The higher the belt, the farther
    // its painted edge swings inward under the toe.
    const kickback = Math.abs(this.body.jolt) * (6 + this.vault.belt * 0.08);
    return this.edge - this.vault.inset - kickback;
  }

  /** Take kicks in event order. The state's damage already includes both hooves. */
  hit(tick: number, ev: Extract<FuryEvent, { type: 'kick' }>) {
    const dent = ev.demolition;
    if (!dent) return;
    const time = tick * STEP;
    const hard = ev.grade === 'perfect';
    const bend = dent.damage / this.seam;
    const step = dent.reaction === 'dent' ? 0 : Math.floor(bend);
    this.vault.pose(tick);
    const side = this.vault.side;
    this.body.hit(time, side, hard, bend);
    this.body.pose(time);
    const strike = this.vault.strike(ev.side, this.contact);
    this.spray.hit(time, strike, step, hard);
    const spark = ev.side === -1 ? this.left : this.right;
    spark.hit(tick, hard, step > 0);
    if (!step) return;
    this.fittings.release(step, time, side, this.body);
    this.seats?.release(step, time);
    if (dent.reaction === 'finish') this.payoff?.release(time, side);
  }

  /** Absolute ticks since the crossing, including the time after the stopwatch stops. */
  pose(elapsedTicks: number, halfWidth = 0) {
    const time = elapsedTicks * STEP;
    this.body.pose(time);
    this.fittings.pose(time, this.body);
    this.seats?.pose(time, this.body);
    this.spray.pose(time, halfWidth);
    this.vault.pose(elapsedTicks);
    const shoes = this.vault.shoes;
    shoes[-1].hold(this.contact);
    shoes[1].hold(this.contact);
    this.left.pose(elapsedTicks, shoes[-1]);
    this.right.pose(elapsedTicks, shoes[1]);
    this.payoff?.pose(time);
  }

  /** Destroy local cuts, keeping the shared page and its six cells with FuryArt. */
  dispose() {
    if (!this.view.destroyed)
      this.view.destroy({ children: true, context: true });
  }
}
