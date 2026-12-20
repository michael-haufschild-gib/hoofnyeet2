import { Container } from 'pixi.js';
import {
  bystander,
  landedRecently,
  rampage,
  wheelPassenger,
} from '../../sim/combat/slay';
import type { FuryState, FuryEvent, Side } from '../../sim/types/types';
import type { Show } from '../show';
import { STEP } from '../../sim/tuning';
import type { SpecialId } from '../../sim/types/special';
import { RIB_SNAP, roomForRibs } from './hang';
import { XrayMare } from './ossein';
import { Hoofprint, MismatchedShoes } from './hoofprint';
import { Roundup } from './roundup';

const STOMPS: readonly SpecialId[] = ['quake', 'bovine', 'runaway', 'gavel'];

type Ring = Pick<Show, 'art' | 'pony'> & {
  stage: Pick<Show['stage'], 'decor' | 'layout'>;
  cues: Pick<Show['cues'], 'play'>;
};

/** The projection follows Buttercup's solved pose and the original attacking impulses. */
export class Stampede {
  private readonly view = new Container({
    label: 'second skeleton',
    visible: false,
  });
  private readonly mare: XrayMare;
  private readonly shadow: MismatchedShoes;
  private readonly heels: Record<Side, Hoofprint>;
  private readonly wheel: Roundup;
  private receipt?: number;
  private lift = -1;
  private rise = -1;
  private exit = -1;

  constructor(show: Ring) {
    const { art, pony, stage } = show;
    this.mare = new XrayMare(art, pony);
    this.shadow = new MismatchedShoes(art);
    this.wheel = new Roundup(art);
    this.heels = { [-1]: new Hoofprint(art, -1), 1: new Hoofprint(art, 1) };
    this.view.addChild(
      this.shadow.view,
      this.wheel.view,
      this.mare.view,
      this.heels[-1].view,
      this.heels[1].view,
    );
    stage.decor.addChild(this.view);
  }

  private book(show: Ring, time: number, on: boolean) {
    if (!on) {
      if (this.rise < 0) return;
      this.exit = time;
      show.cues.play('crack-apart');
      return;
    }
    this.clear();
    this.rise = time;
    show.cues.play('ribs-rise');
  }

  private occupied(show: Ring, s: FuryState) {
    return (
      s.phase !== 'wave' ||
      s.wave !== 0 ||
      !roomForRibs(show.stage.layout) ||
      !!s.meter.special ||
      s.meter.detonationTick !== undefined ||
      s.enemies.some(bystander)
    );
  }

  private launch(show: Ring, s: FuryState, side: Side) {
    const guard = s.meter.guard;
    if (
      this.receipt === undefined ||
      guard?.atHit !== this.receipt ||
      guard.footwork
    )
      return;
    if (
      s.tally.lastSpecial?.atHit !== this.receipt ||
      s.meter.until - s.time < 1.25 ||
      this.occupied(show, s)
    )
      return;
    if (!this.wheel.lift(s, show.stage.layout, side)) return;
    this.receipt = undefined;
    this.lift = s.step;
  }

  private advance(show: Ring, s: FuryState) {
    const elapsed = s.step - this.lift;
    if (this.occupied(show, s) || !rampage(s) || elapsed >= RIB_SNAP + 30) {
      this.wheel.clear();
      this.lift = -1;
    } else if (elapsed === RIB_SNAP) show.cues.play('rib-snap');
  }

  private swing(
    show: Ring,
    s: FuryState,
    ev: Extract<FuryEvent, { type: 'kick' }>,
  ) {
    this.mare.kick(s.time);
    if (ev.d > 0) {
      this.launch(show, s, ev.side);
      this.heels[ev.side].kick(s.time, ev.d, ev.y);
    }
    if (this.lift < 0) this.wheel.steer(s, show.stage.layout, ev.side);
  }

  private admit(
    show: Ring,
    s: FuryState,
    ev: Extract<FuryEvent, { type: 'kill' }>,
  ) {
    if (
      this.lift < 0 &&
      this.exit < 0 &&
      wheelPassenger(ev) &&
      landedRecently(s)
    )
      this.wheel.feed(show.art, ev, s.time, show.stage.layout.span);
  }

  private direct(show: Ring, s: FuryState, ev: FuryEvent) {
    const { time } = s;
    const { span } = show.stage.layout;
    switch (ev.type) {
      case 'special':
        if (ev.stage === 'fire')
          this.receipt =
            !ev.footwork && STOMPS.includes(ev.id)
              ? s.meter.special?.atHit
              : undefined;
        break;
      case 'kick':
        this.swing(show, s, ev);
        break;
      case 'launch':
        if (ev.kind === 'wheel' || ev.kind === 'shadow')
          this.heels[ev.side].follow(time, ev.uid, ev.kind === 'wheel');
        break;
      case 'bowled':
        this.heels[ev.side].hit(time, ev.source, ev.x, ev.y, span);
        break;
      case 'kill':
        this.admit(show, s, ev);
        break;
    }
  }

  /** The wave has no boss plates. Use their empty gap for scores on short
   * screens, or the usual space below the headline on a phone held upright. */
  pocket(layout: Ring['stage']['layout']) {
    if (this.lift < 0) return;
    return layout.board.split ? 'boss' : 'below';
  }

  /** Consume the whole fixed tick before interpolating. A release can travel through two targets on one display frame. */
  read(show: Ring, s: FuryState, events: readonly FuryEvent[]) {
    if (this.lift >= 0) this.advance(show, s);
    for (const ev of events) {
      if (ev.type === 'rampage') this.book(show, s.time, ev.on);
      else if (this.rise >= 0) this.direct(show, s, ev);
    }
  }

  /** Keep attacks and offers in front of the wheel. Let only its bones cross the strike line. */
  pose(show: Ring, s: FuryState, time: number) {
    if (this.rise < 0 && rampage(s)) this.rise = s.time;
    if (this.rise < 0) return;
    const leaving = this.exit < 0 ? 0 : Math.max(0, time - this.exit);
    if (leaving > 0.92) return this.clear();
    const { stage, pony } = show;
    const quiet =
      s.phase === 'dead' ||
      s.phase === 'clear' ||
      s.phase === 'travel' ||
      s.phase === 'pick';
    this.view.visible = !quiet;
    if (!this.view.visible) return;
    const span = stage.layout.span;
    this.shadow.pose(pony, time - this.rise, leaving);
    this.mare.pose(pony, time, this.rise, leaving, s, span);
    const age =
      this.lift >= 0
        ? s.step - this.lift + Math.min(1, Math.max(0, (time - s.time) / STEP))
        : -1;
    this.wheel.pose(s, time, stage.layout, leaving, age);
    this.heels[-1].pose(s, pony, time, span, leaving);
    this.heels[1].pose(s, pony, time, span, leaving);
  }

  /** No corpse can keep the old world atlas alive across a train ride. */
  clear() {
    this.view.visible = false;
    this.rise = -1;
    this.receipt = undefined;
    this.lift = -1;
    this.exit = -1;
    this.wheel.clear();
    this.heels[-1].clear();
    this.heels[1].clear();
  }
}
