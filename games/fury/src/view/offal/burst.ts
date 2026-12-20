import { bankedAttack } from '../specials/bank';
import {
  nextRandom,
  stream,
  type Stream,
} from '../../../../../packages/core/src/index';
import type { FuryCue } from '../../audio/cues';
import { SPECIAL_TICKS } from '../../sim/combat/special';
import type { ActorId } from '../../sim/content/roster';
import { STEP } from '../../sim/tuning';
import type { SpecialAttack } from '../../sim/types/special';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { Remains } from '../players/fall';
import {
  featherCheck,
  mosquitoBurst,
  pigApproval,
  squirrelSuit,
  tailoredGuts,
} from './actors';
import { lastThought, organEncore, recoilHeart } from './ejections';
import { Spillage, type AftermathSheet, type OffalShow } from './motion';
import { heartStamp, sausageRebound, wholeKernel } from './specials';

type Kill = Extract<FuryEvent, { type: 'kill' }>;
type Gag =
  | 'quake'
  | 'dung'
  | 'copter'
  | 'heart'
  | 'brain'
  | 'pig'
  | 'tailor'
  | 'squirrel'
  | 'quill'
  | 'encore'
  | 'mosquito';

/** A kicked body can still be bowling through the queue after leaving its guts behind. */
export type OrganAct = (body: Remains) => {
  cue: FuryCue;
  slug: Remains | null;
};

const KINDS: readonly Kill['kind'][] = [
  'grunt',
  'runner',
  'flyer',
  'tank',
  'thrower',
  'dodger',
];
const PAUSE = Math.ceil(1.45 / STEP);

function powered(s: FuryState, ev: Kill) {
  if (ev.cause === 'rampage') return true;
  if (ev.cause === 'special') return bankedAttack(s) !== undefined;
  if (ev.cause !== 'kick') return false;
  const { damage, cleave, teeth } = s.mods;
  return (
    damage > 1 ||
    (cleave && ev.grade === 'perfect') ||
    (teeth && ev.actor === 'buck')
  );
}

function canSpill(s: FuryState, ev: Kill) {
  return (
    KINDS.includes(ev.kind) &&
    !ev.backfire &&
    ev.actor !== 'skeleton' &&
    powered(s, ev)
  );
}

function flourish(move: SpecialAttack): Gag {
  switch (move.id) {
    case 'quake':
    case 'dung':
    case 'copter':
      return move.id;
    case 'trojan':
    case 'napalm':
      return 'heart';
    case 'gavel':
      return 'quake';
    case 'bovine':
    case 'runaway':
      return 'encore';
    default:
      return 'brain';
  }
}

const ROLES: Partial<Record<ActorId, Gag>> = {
  palePig: 'pig',
  flexPig: 'pig',
  buck: 'squirrel',
  tailor: 'tailor',
  alarmed: 'tailor',
  copier: 'tailor',
  glutton: 'mosquito',
  nurse: 'mosquito',
  peacock: 'quill',
  bass: 'encore',
  kidney: 'encore',
  lungs: 'encore',
  noodles: 'encore',
  countKidney: 'encore',
  intestines: 'encore',
};

const SHEET: Partial<Record<Gag, AftermathSheet>> = {
  pig: 'blood-drive',
  mosquito: 'blood-drive',
  squirrel: 'dentition',
  tailor: 'haberdashery',
  quill: 'birdbrain',
};

function available(show: OffalShow, gag: Gag) {
  const sheet = SHEET[gag];
  return !sheet || show.art.get('/arcade/' + sheet + '.webp').width > 1;
}

function play(gag: Gag, p: Spillage, ev: Kill, returning: boolean): FuryCue {
  switch (gag) {
    case 'pig':
      pigApproval(p);
      return 'kill-squish';
    case 'squirrel':
      squirrelSuit(p);
      return 'jaws-plink';
    case 'tailor':
      tailoredGuts(p, ev.actor === 'copier');
      return 'scissor-rip';
    case 'mosquito':
      mosquitoBurst(p);
      return 'kill-rupture';
    case 'quill':
      featherCheck(p);
      return 'scissor-shave';
    case 'encore':
      organEncore(p);
      return 'proc-wig';
    case 'heart':
      recoilHeart(p);
      return 'kill-rupture';
    case 'brain':
      lastThought(p);
      return 'sun-bone';
    case 'quake':
      heartStamp(p);
      return 'judges';
    case 'dung':
      wholeKernel(p, returning ? -1 : 1);
      return 'jaws-chomp';
    case 'copter':
      sausageRebound(p);
      return 'mend';
  }
}

function projectile(p: Spillage, gag: Gag): Remains {
  const texture = p.art.common(
    gag === 'heart' || gag === 'pig' ? 'carnage/brain' : 'carnage/heart',
  );
  const height = Math.max(48, Math.min(76, p.body.height * 0.78));
  return {
    texture,
    x: p.body.x,
    y: p.body.y,
    height,
    width: (height * 1.18 * texture.width) / texture.height,
    flip: p.side,
    blood: p.body.blood,
    ...(p.body.struck ? { struck: true } : {}),
  };
}

/** The drive already carries a special's passenger. A drive from the hoof needs a replacement even if it struck again in the same tick. */
function onRelease(
  show: OffalShow,
  ev: Kill,
  gag: Gag,
  tick: number,
  move: SpecialAttack | undefined,
): OrganAct {
  const drive = !move && ev.grade === 'perfect' && ev.kind !== 'dodger';
  const returning =
    move !== undefined && (tick - move.startTick) * 2 >= SPECIAL_TICKS[move.id];
  return (body) => {
    const p = new Spillage(show, body, ev.side);
    return {
      cue: play(gag, p, ev, returning),
      slug: drive ? projectile(p, gag) : null,
    };
  };
}

/** One rare, directed organ gag at a time. Its spacing belongs to the level's presentation. */
export class Offal {
  private nextStep = 0;
  private tried = -1;
  private special = -1;
  private remaining = 0;
  private last?: Gag;
  private previous?: Gag;

  private ejection(ev: Kill, rng: Stream): Gag {
    if (this.last === 'heart') return 'brain';
    if (this.last === 'brain') return 'heart';
    const high = ev.kind === 'flyer' || ev.side === 1;
    return nextRandom(rng) < (high ? 0.74 : 0.26) ? 'brain' : 'heart';
  }

  private choose(
    show: OffalShow,
    s: FuryState,
    ev: Kill,
    rng: Stream,
    move?: SpecialAttack,
  ): Gag {
    const act = ROLES[ev.actor];
    if (
      move &&
      flourish(move) !== this.last &&
      (!act || nextRandom(rng) < 0.67)
    )
      return flourish(move);
    if (act && act !== this.last && available(show, act)) return act;
    if (
      s.stop >= 12 &&
      this.last !== 'encore' &&
      this.previous !== 'encore' &&
      nextRandom(rng) < 0.38
    )
      return 'encore';
    return this.ejection(ev, rng);
  }

  private slot(s: FuryState, move: SpecialAttack | undefined) {
    if (move && move.startTick === this.special) return false;
    this.tried = s.step;
    if (move) this.special = move.startTick;
    this.remaining--;
    return s.step >= this.nextStep;
  }

  /** Reserve the punchline on the actual contact tick. Only the player releasing its last held pose can play it. */
  book(show: OffalShow, s: FuryState, ev: Kill, x: number): OrganAct | null {
    if (!canSpill(s, ev)) return null;
    if (this.tried === s.step || Math.abs(x) >= show.stage.layout.span - 12)
      return null;
    const move = ev.cause === 'special' ? bankedAttack(s) : undefined;
    if (!this.slot(s, move)) return null;
    const rng = stream(
      s.seed,
      'fury:offal',
      s.stop,
      s.step - s.levelStep,
      ev.uid,
    );
    // A new deliberate special sometimes leapfrogs the body count. It
    // still has to leave enough room for the previous joke to finish.
    if (this.remaining > 0 && (!move || nextRandom(rng) >= 0.42)) return null;
    const gag = this.choose(show, s, ev, rng, move);
    this.nextStep = s.step + PAUSE;
    this.remaining = 4 + Math.floor(4 * nextRandom(rng));
    this.previous = this.last;
    this.last = gag;
    return onRelease(show, ev, gag, s.step, move);
  }
}
