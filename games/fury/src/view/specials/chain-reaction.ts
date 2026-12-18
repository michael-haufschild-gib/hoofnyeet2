import { DETONATION_TICKS } from '../../sim/combat/detonation';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { FuryStage } from '../stage';
import { toUnit, type Show } from '../show';
import { Fireball } from './fireball';
import { LastLamb } from './survivor';
import { Warhead } from './warhead';

type Detonation = Extract<FuryEvent, { type: 'detonation' }>;

function erupt(show: Show) {
  const { stage, arena } = show;
  const at = toUnit(stage.layout, 0, -24);
  stage.shake(0.94);
  stage.zoomPunch(0.105);
  show.ink.shock(at.x, at.y, 1.38);
  show.pony.burst(0.62);
  arena.crowd.rave(5);
  arena.crowd.cheer(0);
  for (const side of [-1, 1] as const) {
    show.gore.spray(side * 22, -14, 0xffaf24, 19, side, 0.7);
    arena.crowd.splash(side * 137, 0xff7021, 0.92);
    for (const x of arena.props.smash(side * 245, 260, side))
      show.gore.spray(x, -47, 0xe48724, 7, side, 0.67);
  }
}

/** The crowd attack can coincide with a banked move or a weapon. No other act owns its timer. */
export class ChainReaction {
  private readonly charge: Warhead;
  private readonly blast: Fireball;
  private readonly sheep: LastLamb;
  private landing = -1;
  private laughed = false;
  constructor(stage: FuryStage, art: FuryArt) {
    this.charge = new Warhead(stage.floor, stage.actors, art);
    this.blast = new Fireball(stage.decor, art);
    this.sheep = new LastLamb(stage.decor, art);
  }

  /** Keep both cues even when one frame processes takeoff and a fresh special. */
  cue(show: Show, ev: Detonation, tick: number) {
    if (ev.stage === 'launch') {
      this.landing = tick + DETONATION_TICKS;
      this.laughed = false;
      show.stage.shake(0.33);
      show.arena.crowd.rave(3);
      return;
    }
    this.landing = tick;
    erupt(show);
  }

  /** Keep the flight path and the cloud's grin clear until the last embers. */
  get onStage() {
    return this.landing >= 0;
  }

  /** Measure from impact. Both fire and embers continue into a lull. */
  pose(show: Show, s: FuryState, tick: number) {
    if (this.landing < 0) return;
    const { span, zoom, ground } = show.stage.layout;
    const { bodyX, bodyY } = show.pony;
    const t = (tick - this.landing) * STEP;
    const stop =
      t >= 1.9 ||
      s.phase === 'dead' ||
      s.phase === 'clear' ||
      s.phase === 'travel';
    const time = stop ? 2 : t;
    this.charge.pose(
      stop ? -1 : tick - this.landing + DETONATION_TICKS,
      bodyX,
      bodyY,
    );
    this.blast.pose(time, span, ground / zoom);
    this.sheep.pose(time, span);
    if (stop) {
      this.landing = -1;
      return;
    }
    if (!this.laughed && time >= 0.19) {
      this.laughed = true;
      show.cues.play('last-laugh');
    }
  }
}
