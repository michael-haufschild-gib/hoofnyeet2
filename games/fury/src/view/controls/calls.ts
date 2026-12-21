import type { FuryState } from '../../sim/types/types';
import { powerLink } from '../specials/bank';
import { LESSON_TIME, nextCall, specialBilling, type Card } from './headline';

/** Opening copy can wait for a performance. Its reply belongs to the attempt itself. */
export interface BannerCall extends Card {
  cue?: 'level' | 'chapter' | 'reply';
}

/** Seconds for the lettering to land, including the warning's quiet lead-in. */
export const SLAM_TIME = 0.16;

/** A spent phrase answers at the size of a minor call without yielding to a combo. */
export const SWITCH_TRICKS: BannerCall = {
  title: 'SWITCH TRICKS!',
  sub: 'GIVE THAT ONE A REST',
  color: 0x84faff,
  span: 1,
  minor: true,
  cue: 'reply',
};

function order(
  card: BannerCall,
  prior: BannerCall | null,
  age: number,
  span: number,
) {
  if (!prior || age >= span) return 'play';
  if (prior.cue === 'reply' && card.minor) return 'drop';
  if (card.cue === 'reply' && prior.move === 'command') return 'answer';
  if (card.cue === 'reply' && (prior.cue || prior.lesson)) return 'play';
  return nextCall(card, prior, age, span);
}

function holdsPlace(first: BannerCall | undefined, card: BannerCall) {
  if (first?.cue === 'reply') return !!card.minor;
  return (
    first?.move === 'warning' && (card.move === 'auto' || card.cue === 'reply')
  );
}

function interrupted(prior: BannerCall, card: BannerCall, age: number) {
  if (prior.cue === 'chapter')
    return age < LESSON_TIME && !card.ink && card.cue !== 'level';
  // At high refresh rates the warning can be a single frame ahead of the command.
  return prior.move === 'warning' && age < SLAM_TIME && specialBilling(card);
}

/** Keep interrupted copy at the head of the same bill, behind live attacks. */
export function scheduleCall(
  pending: BannerCall[],
  card: BannerCall,
  prior: BannerCall | null,
  age: number,
  span: number,
) {
  const turn = order(card, prior, age, span);
  const first = pending[0];
  if (turn === 'drop' || holdsPlace(first, card)) return 'drop';
  if (first?.cue === 'reply' || first?.move === 'warning') pending.shift();
  if (turn === 'answer' || turn === 'follow') pending.unshift(card);
  else if (prior && interrupted(prior, card, age)) pending.unshift(prior);
  return turn;
}

/** An opening belongs to the level reveal and its first wave only. */
function chapterOver(s: FuryState) {
  return s.wave !== 0 || (s.phase !== 'intro' && s.phase !== 'wave');
}

/** A pending thumb pair or POWER phrase can resolve on the very next draw. */
export function reservingCall(s: FuryState) {
  return powerLink(s) || s.meter.solo?.kind === 'gold';
}

/** A repeat can answer at the end of the paid title, never after a new attempt or a cutaway. */
export function retireCall(
  pending: BannerCall[],
  card: BannerCall | null,
  s: FuryState,
  stunt: boolean,
) {
  if (pending[0]?.cue === 'reply') {
    const live = s.phase === 'boss' || s.phase === 'wave';
    if (stunt || !live || reservingCall(s)) pending.shift();
  }
  if (card?.cue === 'chapter') return chapterOver(s);
  return !!card?.ready && powerLink(s);
}

/** Release only the part of the bill still relevant to this fight. */
export function nextScheduled(pending: BannerCall[], s: FuryState) {
  if (pending[0]?.cue === 'chapter') {
    if (chapterOver(s)) {
      while (pending[0]?.cue === 'chapter') pending.shift();
    } else if (reservingCall(s)) return;
  }
  const card = pending.shift();
  return s.phase === 'boss' || card?.move !== 'warning' ? card : undefined;
}
