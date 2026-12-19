import { Container } from 'pixi.js';
import { rampage, wheelPassenger } from '../../sim/combat/slay';
import type { FuryState, FuryEvent, Side } from '../../sim/types/types';
import type { Show } from '../show';
import { XrayMare } from './ossein';
import { Hoofprint, MismatchedShoes } from './hoofprint';
import { Roundup } from './roundup';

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

  private direct(show: Ring, time: number, ev: FuryEvent) {
    const { span } = show.stage.layout;
    switch (ev.type) {
      case 'kick':
        this.mare.kick(time);
        this.wheel.steer(time, ev.side);
        if (ev.d > 0) this.heels[ev.side].kick(time, ev.d, ev.y);
        break;
      case 'launch':
        if (ev.kind === 'wheel' || ev.kind === 'shadow')
          this.heels[ev.side].follow(time, ev.uid, ev.kind === 'wheel');
        break;
      case 'bowled':
        this.heels[ev.side].hit(time, ev.source, ev.x, ev.y, span);
        break;
      case 'kill':
        if (this.exit < 0 && wheelPassenger(ev))
          this.wheel.feed(show.art, ev, time, span);
        break;
    }
  }

  /** Consume the whole fixed tick before interpolating. A release can travel through two targets on one display frame. */
  read(show: Ring, s: FuryState, events: readonly FuryEvent[]) {
    for (const ev of events) {
      if (ev.type === 'rampage') this.book(show, s.time, ev.on);
      else if (this.rise >= 0) this.direct(show, s.time, ev);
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
    const small =
      s.meter.detonationTick !== undefined || s.meter.special !== undefined;
    this.shadow.pose(pony, time - this.rise, leaving);
    this.mare.pose(pony, time, this.rise, leaving, small, span);
    this.wheel.pose(s, time, span, leaving);
    this.heels[-1].pose(s, pony, time, span, leaving);
    this.heels[1].pose(s, pony, time, span, leaving);
  }

  /** No corpse can keep the old world atlas alive across a train ride. */
  clear() {
    this.view.visible = false;
    this.rise = -1;
    this.exit = -1;
    this.wheel.clear();
    this.heels[-1].clear();
    this.heels[1].clear();
  }
}
