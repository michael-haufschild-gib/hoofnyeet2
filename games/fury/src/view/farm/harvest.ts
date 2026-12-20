import { bankedAttack } from '../specials/bank';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { Show } from '../show';
import { powerStrokes } from '../scenery/strokes';
import type { Windmill } from '../scenery/windmill';
import { BlackCat } from './clap';
import { Harrow } from './harrow';
import { HollywoodSmile } from './smile';
import { SpeedTrap } from './speed-trap';

type Launch = Extract<FuryEvent, { type: 'launch' }>;

function paid(events: readonly FuryEvent[], uid: number) {
  for (const ev of events)
    if (ev.type === 'kill' && ev.uid === uid) return ev.cause === 'special';
  return false;
}

function busier(s: FuryState, events: readonly FuryEvent[]) {
  let balance = 0;
  for (const e of s.enemies) {
    if (e.crossed || e.kind === 'shot') continue;
    balance += e.side;
  }
  for (const ev of events) {
    if (ev.type === 'kill') balance += ev.side;
  }
  return balance < 0 ? -1 : 1;
}

function drive(s: FuryState, events: readonly FuryEvent[]) {
  let found: Launch | undefined;
  for (const ev of events) {
    if (ev.type !== 'launch' || ev.kind !== 'drive' || !paid(events, ev.uid))
      continue;
    if (!found || busier(s, events) === ev.side) found = ev;
  }
  return found;
}

/** The Farm's first wheel and first smile each belong to this visit. All timing comes from play. */
export class Harvest {
  private readonly wheel;
  private readonly cues;
  private readonly cat;
  private readonly smile;
  private readonly speed;
  private side: Side = 1;

  constructor(show: Show, mill: Windmill) {
    const { art, stage } = show;
    this.wheel = new Harrow(art, mill);
    this.cues = show.cues;
    this.cat = new BlackCat(art);
    this.smile = new HollywoodSmile(art);
    this.speed = new SpeedTrap(art, mill);
    stage.decor.addChild(this.wheel.view);
    stage.air.addChild(this.cat.view);
    stage.screen.addChildAt(this.smile.view, 0);
    stage.fx.addChild(this.speed.view);
  }

  private letGo(show: Show, s: FuryState, events: readonly FuryEvent[]) {
    const line = drive(s, events);
    if (!line && !s.wave) return;
    const side = line?.side ?? this.side;
    const pin = line ? show.front.wheel(side, line.uid) : null;
    this.wheel.detach(s.time, side, pin);
    this.speed.loose(s.time);
    show.cues.play('axle');
  }

  /** The first snag starts at the actual victim. A third pulls the cow free. */
  strike(side: Side, x: number, time: number) {
    this.side = side;
    if (this.wheel.turnBy(time, side, x)) this.cues.play('yanked');
  }

  private hoof(time: number, ev: FuryEvent) {
    if (ev.type === 'kill' && ev.cause === 'kick' && ev.actor === 'sheep')
      this.smile.show(time, ev.side, ev.x);
    if (ev.type !== 'kick') return;
    this.smile.hit(time);
    this.speed.fire(time);
    if (ev.d > 0) this.strike(ev.side, ev.d * ev.side, time);
  }

  /** The receipt comes after the kicks. Refunds keep the sails intact. */
  read(show: Show, s: FuryState, events: readonly FuryEvent[]) {
    const move = bankedAttack(s);
    if (move?.id === 'quake')
      this.cat.rise(
        move.startTick,
        move.atHit === s.tally.lastSpecial?.atHit,
        busier(s, events),
      );
    for (const ev of events) this.hoof(s.time, ev);
    if (!this.wheel.released) powerStrokes(this, s.time, events);
    if (!this.wheel.released) this.letGo(show, s, events);
    if (s.wave === 1) this.speed.land(s.time);
  }

  frame(show: Show, time: number) {
    const layout = show.stage.layout;
    this.wheel.frame(time, layout);
    this.speed.frame(show, time);
    if (this.smile.frame(time, layout)) show.cues.play('veneers');
    if (this.cat.frame(time, layout)) show.cues.play('applause');
  }

  dispose() {
    this.wheel.view.destroy({ children: true, context: true, style: true });
    this.cat.view.destroy({ children: true });
    this.smile.view.destroy({ children: true });
    this.speed.view.destroy({ children: true });
  }
}
