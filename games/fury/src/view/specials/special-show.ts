import { beltSwing } from '../footwork/bandolier/blocking';
import { bankedAttack } from './bank';
import { FOOTWORK_BILL } from '../../content/footwork';
import { SPECIALS } from '../../content/specials';
import { specialReady } from '../../sim/combat/charge';
import { SPECIAL_TICKS, specialReach } from '../../sim/combat/special';
import type { SpecialAttack } from '../../sim/types/special';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { Company } from '../encores/company';
import { pictureOf } from '../gear/acts';
import type { Show } from '../show';
import type { FuryStage } from '../stage';
import { Aftershock } from './aftershock';
import { BlackBelt } from './black-belt';
import { ChainReaction } from './chain-reaction';
import { Fault } from './fault';
import { SpecialGuard } from './guard';
import { Rotor } from './rotor';

const GOLD = 0xffdb6c;
const PAYOFF = {
  quake: { chip: 'clod', cry: 'KRAK!' },
  dung: { chip: 'corn', cry: 'SPLAT!' },
  copter: { chip: 'link', cry: 'MINCED!' },
  trojan: { chip: 9, cry: 'STABBED!' },
  napalm: { chip: 8, cry: 'EXTRA HOT!' },
  bovine: { chip: 9, cry: 'MILKED!' },
  runaway: { chip: 5, cry: 'ALL ABOARD!' },
  gavel: { chip: 11, cry: 'GUILTY!' },
  cluck: { chip: 5, cry: 'SCRAMBLED!' },
  orbital: { chip: 13, cry: 'FRIED!' },
} as const;

function billingTime(id: SpecialAttack['id'], stop: number) {
  if (id === 'orbital') return SPECIAL_TICKS.orbital * STEP;
  // Give the first clap time to show both palms above the smoke.
  return stop === 0 && id === 'quake' ? 0.93 : 1.15;
}

function announceCharge(show: Show, s: FuryState, name: string) {
  if (!specialReady(s)) return;
  const first = s.tutorial && !s.tally.lastSpecial;
  show.banner.show({
    ready: first ? 'PRESS GOLD' : name,
    title: 'SPECIAL READY!',
    sub: first ? 'PRESS GOLD FOR BOTH SIDES' : name + ' · BOTH SIDES',
    color: GOLD,
    span: 1.25,
    minor: true,
  });
}

/** When the cast fills one wing, print the receipt over the targets in the other. */
export function stageCommandAward(
  show: Show,
  s: FuryState,
  ev: Extract<FuryEvent, { type: 'footwork' }>,
) {
  if (!ev.points) return;
  const { cx, play } = show.stage.layout;
  let x = cx;
  const move = s.meter.special;
  if (ev.code === 'LLXRR.RX' && move) {
    const turn = beltSwing(s.step - move.startTick);
    x += ev.side * cx * (turn < 0.5 ? 0.56 : -0.56);
  }
  show.popups.show('+' + ev.points, x, play * 0.36, {
    color: 0x84faff,
    size: 37,
  });
}

/** A fresh charge and a deliberate button press can land in either order on the same tick. */
export function stageSpecial(
  show: Show,
  s: FuryState,
  event: Extract<FuryEvent, { type: 'special' }>,
) {
  const card = SPECIALS[event.id];
  if (event.stage === 'ready') return announceCharge(show, s, card.name);
  if (event.footwork) {
    const act = FOOTWORK_BILL[event.footwork.code];
    show.banner.show({
      move: 'command',
      title: act.name.toUpperCase(),
      sub: act.payoff.toUpperCase(),
      color: 0x84faff,
      span: 1.36,
    });
    show.arena.crowd.rave(4);
    return;
  }
  show.banner.show({
    move: event.id === 'orbital' ? 'orbital' : 'special',
    title: card.name,
    sub: card.cry,
    color: GOLD,
    span: billingTime(event.id, s.stop),
  });
  show.pony.burst(0.22);
  show.stage.zoomPunch(0.045);
  show.arena.crowd.rave(3);
}

/** Each struck target throws a fragment of the thing that hit it. */
export function specialHit(
  show: Show,
  attack: SpecialAttack,
  side: Side,
  x: number,
  from: number,
) {
  const reward = PAYOFF[attack.id];
  const bit = pictureOf(fragment(show.art, attack.id), 33 + show.roll() * 16);
  const distance = 84 + show.roll() * 146;
  const height = 96 + show.roll() * 90;
  const span = 0.53 + show.roll() * 0.26;
  const fling = side * distance;
  show.extras.play(span, bit, (k) => {
    bit.position.set(x + fling * k, from * (1 - k) - height * 4 * k * (1 - k));
    bit.rotation = side * k * 8;
    bit.alpha = Math.min(1, (1 - k) * 6);
  });
  if (attack.id === 'dung') show.gore.spray(x, from, 0x88421c, 11, side, 0.65);
  return reward.cry;
}

function fragment(art: FuryArt, id: SpecialAttack['id']) {
  if (id === 'quake' || id === 'dung' || id === 'copter')
    return art.stunt(PAYOFF[id].chip);
  return art.cutout(id, PAYOFF[id].chip);
}

/**
 * One reusable cast for the banked attack. The sim owns every contact and
 * its radius. Sampling that same interval keeps both lanes true after a hitch.
 */
export class SpecialShow {
  private readonly aftermath: Aftershock;
  private readonly guard: SpecialGuard;
  readonly atomic: ChainReaction;
  private readonly cast: Company;
  private readonly fault: Fault;
  private readonly duel: BlackBelt;
  private readonly rotor: Rotor;
  private readonly taps: Record<Side, number> = { [-1]: -1, 1: -1 };
  private readonly hits: Record<Side, number> = { [-1]: -1, 1: -1 };
  private start = -1;
  private cued = false;
  private dragon: 'coiled' | 'out' | 'burst' = 'coiled';

  constructor(stage: FuryStage, art: FuryArt) {
    this.aftermath = new Aftershock(stage.decor, art);
    this.guard = new SpecialGuard(stage.actors, art);
    this.atomic = new ChainReaction(stage, art);
    this.cast = new Company(stage.decor, art, stage.overhead);
    this.fault = new Fault(stage, art);
    this.duel = new BlackBelt(stage, art);
    this.rotor = new Rotor(stage, art);
  }

  /** Two thumbs can land together between rendered frames. Keep the arc of each strike. */
  cue(show: Show, ev: FuryEvent, tick: number) {
    this.cued = true;
    switch (ev.type) {
      case 'kick':
      case 'super':
        if (this.taps[ev.side] !== tick) this.atomic.kick(tick, ev.side);
        this.taps[ev.side] = tick;
        break;
      case 'detonation':
        this.atomic.cue(show, ev, tick);
        break;
      case 'hit':
        if (ev.source === 'special' && !ev.footwork) this.hits[ev.side] = tick;
        break;
      case 'special':
        if (ev.stage === 'ready') this.cast.warm(ev.id);
        break;
      case 'bonk':
        if (ev.guarded) this.guard.block(ev.side, tick);
    }
  }

  private snap(side: Side, tick: number) {
    return this.pulse(Math.max(this.taps[side], this.hits[side]), tick);
  }

  private pulse(at: number, tick: number) {
    return at < this.start ? 0 : Math.max(0, 1 - (tick - at) / 16);
  }

  /** After the last active frame only ballistic debris can remain. */
  update(show: Show, s: FuryState, renderTime: number, previewing: boolean) {
    const move = s.phase === 'dead' ? undefined : bankedAttack(s);
    const current = move?.startTick ?? -1;
    const fresh = this.start !== current;
    if (fresh) {
      this.start = current;
      this.cast.clear(s.phase);
      this.fault.view.visible = move?.id === 'quake';
      this.duel.visible = move?.id === 'dung';
      this.rotor.visible = move?.id === 'copter';
    }
    const offset = Math.max(0, Math.min(1, (renderTime - s.time) / STEP));
    const live = s.phase === 'wave' || s.phase === 'boss' || s.phase === 'lull';
    const tick = s.step + offset;
    this.guard.pose(s, tick, show.pony.bodyX, show.pony.bodyY, this.taps);
    this.aftermath.seek(tick, show.stage.layout.span, move, live);
    this.atomic.pose(show, s, tick);
    const act = move && this.perform(show, move, tick, fresh);
    if (act && s.phase === 'clear') show.stage.finishSpecial(act);
    const collision = show.front.pose(
      Math.max(tick * STEP, show.cast.impactClock),
      this.rotor,
      this.duel,
    );
    if (collision) {
      show.gore.spray(0, collision, 0xb60718, 5, -1.12, 0.57);
      show.gore.spray(0, collision, 0xb60718, 5, 1.12, 0.57);
      show.cues.play('smack', 0.5);
    }
    // Leave the input frame and the impact itself free of the next costume.
    if (!this.cued && !previewing && !collision) this.cast.anticipate(s);
    this.cued = false;
  }

  private perform(
    show: Show,
    move: SpecialAttack,
    tick: number,
    fresh: boolean,
  ) {
    const t = Math.min(1, (tick - this.start) / SPECIAL_TICKS[move.id]);
    const reach = specialReach(move.id, t);
    switch (move.id) {
      case 'quake':
        return this.fault.pose(show, t, reach, fresh);
      case 'dung':
        return this.kiai(show, tick, t, reach, fresh);
      case 'copter':
        return this.rotor.pose(show.pony, t, reach);
      default:
        return this.cast.pose(
          show,
          move,
          t,
          reach,
          this.snap(-1, tick),
          this.snap(1, tick),
          this.pulse(this.hits[-1], tick),
          this.pulse(this.hits[1], tick),
        );
    }
  }

  private kiai(
    show: Show,
    tick: number,
    t: number,
    reach: number,
    fresh: boolean,
  ) {
    if (fresh) {
      this.dragon = 'coiled';
      show.cues.play('bowel-solo');
    }
    if (this.dragon === 'coiled' && t >= 0.36) {
      this.dragon = 'out';
      show.cues.play('stool-dragon');
      show.stage.shake(0.34);
      show.arena.crowd.cheer(0);
    }
    if (this.dragon === 'out' && t >= 0.87) {
      this.dragon = 'burst';
      show.cues.play('smack');
      show.stage.shake(0.29);
      show.gore.spray(0, -174, 0x97340f, 18, 0, 0.74);
      show.gore.spray(0, -174, 0xffce34, 8, 0, 0.54);
    }
    return this.duel.pose(
      t,
      reach,
      show.stage.layout.span,
      this.snap(-1, tick),
      this.snap(1, tick),
    );
  }
}
