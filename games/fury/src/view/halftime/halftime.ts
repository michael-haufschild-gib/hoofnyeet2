import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryCues } from '../../audio/player';
import type { FuryArt } from '../art';
import type { CastView } from '../cast';
import type { PonyView } from '../pony-view';
import { Punch } from './punch';
import type { Player } from '../players/player';
import type { FuryStage } from '../stage';
import { shootsHoops } from './hogball';
import { KittenLine } from './kittens';
import { Rim } from './rim';
import { Birds } from './roosters';

type Stage = Pick<FuryStage, 'decor' | 'layout'>;

function stillAlternating(tape: readonly Side[]) {
  if (tape.length < 4) return false;
  for (let i = tape.length - 1; i > tape.length - 4; i--)
    if (tape[i] === tape[i - 1]) return false;
  return true;
}

/** Only the official tape can break a dance. A forgiven tap and a saved GOOD leave it running. */
function dance(line: KittenLine, s: FuryState, events: readonly FuryEvent[]) {
  if (line.act !== 'dancing') return;
  for (const ev of events) {
    if (ev.type === 'kick') line.kick(s.time, ev.side);
    if (ev.type === 'trick' && ev.id === 'riverdance') {
      line.finish(s.time, true);
      return;
    }
  }
  if (s.phase === 'clear' || !stillAlternating(s.tape))
    line.finish(s.time, false);
}

/** Rail guests and the emergency plush. No cameo decides when a tap scores. */
export class Halftime {
  private readonly stage: Stage;
  private readonly art: FuryArt;
  private readonly cues: Pick<FuryCues, 'play'>;
  private booked = false;
  private line: KittenLine | null = null;
  private birds: Birds | null = null;
  private rim: Rim | null = null;
  private punch: Punch | null = null;

  constructor(stage: Stage, art: FuryArt, cues: Pick<FuryCues, 'play'>) {
    this.stage = stage;
    this.art = art;
    this.cues = cues;
  }

  /** A whole tick, including both feet, before the last prize can leave the cast. */
  read(s: FuryState, events: readonly FuryEvent[]) {
    if (s.stop < 2) return;
    for (const ev of events) this.book(s, ev);
    if (this.line) dance(this.line, s, events);
    this.birds?.read(s, events);
  }

  private book(s: FuryState, ev: FuryEvent) {
    if (ev.type === 'trick' && s.stop >= 3 && !this.booked)
      this.chorus(s.time, ev);
    if (ev.type === 'spawn' && !this.birds && s.stop % 2 === 0)
      this.court(s, ev.uid);
    if (ev.type === 'flip' && ev.coins !== undefined) this.raise(s, ev.uid);
    if (ev.type === 'kill' && this.rim?.uid === ev.uid) this.cues.play('huss');
    if (ev.type === 'bonk' && this.rim?.uid === ev.uid) this.rim.miss(s.time);
  }

  private chorus(time: number, ev: Extract<FuryEvent, { type: 'trick' }>) {
    if (ev.id !== 'scissor' && ev.id !== 'riverdance') return;
    this.booked = true;
    this.line = new KittenLine(this.art, time, ev.side);
    this.stage.decor.addChild(this.line.view);
    this.cues.play('kittens');
  }

  private court(s: FuryState, uid: number) {
    const actor = s.enemies.find((e) => e.uid === uid)?.actor;
    if (actor !== 'braces' && actor !== 'frenchie') return;
    this.birds = new Birds(this.art, s.time);
    this.stage.decor.addChild(this.birds.view);
  }

  private raise(s: FuryState, uid: number) {
    const bank = s.enemies.find((e) => e.uid === uid);
    if (!bank || !shootsHoops(s.stop, bank.actor)) return;
    this.cues.play('huss');
    if (bank.flips || bank.path.type !== 'arc') return;
    this.rim = new Rim(this.art, uid, bank.path.to < 0 ? -1 : 1, s.time);
    this.stage.decor.addChild(this.rim.view);
  }

  /** The dancing line retires on its own clock, including after a winning punt. */
  get kittens() {
    return this.line?.view;
  }

  /** Called at physical release, after the normal shoe deformation and contact hold. */
  dunk(uid: number, toy: Player, pay: (x: number, y: number) => void) {
    if (this.rim?.uid !== uid) return false;
    this.rim.dunk(toy, (x, y) => {
      this.cues.play('backboard');
      pay(x, y);
    });
    return true;
  }

  /** A rescue can come in any world, including before the rail has its first booking. */
  revive(time: number, pony: PonyView, fx: FuryStage['fx']) {
    this.punch?.clear();
    this.punch = new Punch(this.art, fx, pony, this.cues, time);
  }

  /** Transfer only the perk victims who were on screen for this exact rescue. */
  eject(time: number, uid: number, side: Side, cast: CastView) {
    return (
      this.punch?.collect(time, this.stage.layout.span, uid, side, cast) ??
      false
    );
  }

  /** Absolute time keeps delayed and simultaneous inputs on the same pose at any frame rate. */
  pose(time: number) {
    const layout = this.stage.layout;
    if (this.punch && !this.punch.pose(time, layout.span)) {
      this.punch.clear();
      this.punch = null;
    }
    if (this.line && !this.line.pose(layout, time)) {
      this.line.view.destroy({ children: true });
      this.line = null;
    }
    if (this.birds?.meet(time)) this.cues.play('beaks');
    if (this.birds && !this.birds.pose(time, layout.span)) {
      this.birds.view.destroy({ children: true });
      this.birds = null;
    }
    if (this.rim && !this.rim.pose(time, layout.span)) {
      this.rim.view.destroy({ children: true });
      this.rim = null;
    }
  }

  /** A retry can't inherit a missed bank, broken tap pattern or waiting pair. */
  clear() {
    this.punch?.clear();
    this.punch = null;
    this.line?.view.destroy({ children: true });
    this.birds?.view.destroy({ children: true });
    this.rim?.view.destroy({ children: true });
    this.line = null;
    this.birds = null;
    this.rim = null;
    this.booked = false;
  }
}
