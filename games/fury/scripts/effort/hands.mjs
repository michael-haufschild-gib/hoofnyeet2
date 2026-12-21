import { FOOTWORK } from '../../src/sim/footwork.ts';
import { MobileAttention, mobileReaction } from '../players/attention.mjs';
import { mobilePerson, mobileStream, MOBILE_HZ } from '../players/people.mjs';
import { mobilePhrase } from '../players/phrases.mjs';
import { nextMobilePage } from '../players/rotate.mjs';
import { mobileScreen } from '../players/screen.mjs';
import { MobileThumbs } from '../players/thumbs.mjs';

const tickMs = 1000 / MOBILE_HZ;

/** The paired and alternating controls only see combat start and stop. All trained hands use the same HUD cues. */
export const effortStyles = {
  alt5: { blind: true, rate: 5 },
  alt8: { blind: true, rate: 8 },
  alt10: { blind: true, rate: 10 },
  alt12: { blind: true, rate: 12 },
  flat12: { blind: true, rate: 12, steady: true },
  pair600: { blind: true, period: 600 },
  pair360: { blind: true, period: 360 },
  feel: { pages: 0 },
  repeat1: { repeat: 1 },
  repeat2: { repeat: 2 },
  one: { pages: 1 },
  two: { pages: 2 },
  four: { pages: 4 },
  six: { pages: 6 },
  book: { pages: FOOTWORK.length },
  expert: { pages: FOOTWORK.length, elite: true, rate: 9 },
  pressBoss: { pages: FOOTWORK.length, elite: true, rate: 9, pressBoss: true },
};

function profile(style, participant) {
  return mobilePerson({
    cohort: style.elite ? 'speedrunner' : 'enthusiast',
    participant,
    hz: 60,
    sight: 'feel',
    stamped: true,
    rate: style.rate ?? 7.25,
    slip: style.elite ? 0.035 : 0.08,
    pressError: style.elite ? 0.002 : 0.005,
    sameMs: 166,
    moveMs: style.elite ? 200 : 240,
  });
}

// Each planned box follows the last physical down. A slow reach delays the rest
// of a phrase. An intended pair may still split or miss a rolling deadline.
function deliver(p) {
  const { hands, notes, position } = p;
  const note = notes[position];
  const previous = notes[position - 1];
  let at = p.next;
  if (previous) {
    const floor = previous.pair ? 0 : p.floor;
    at = p.lastDown + Math.max(floor, note.at - previous.at);
  }
  if (at > hands.now) return false;
  if (note.pair) {
    const other = notes[position + 1].pad;
    if (!hands.available(other)) return false;
    at = Math.max(at, hands.reach(other));
  }
  p.partner = !!previous?.pair;
  if (!hands.press(note.pad, p.context, false, at)) return false;
  p.lastDown = hands.edgeAt;
  p.position++;
  if (p.position < notes.length) return true;
  p.notes = null;
  p.next = hands.edgeAt + p.gap;
  return false;
}

function chooseMove(p, view) {
  if (p.style.repeat) return p.style.repeat - 1;
  return nextMobilePage(p.known, p.cursor, view.resting);
}

function phrase(p, index) {
  const { person, hands, score, mistake } = p;
  const plan = mobilePhrase(
    index,
    p.next,
    0,
    person,
    score,
    hands.load(),
    mistake,
  );
  p.plans++;
  p.slips += Number(plan.slip);
  p.notes = plan.notes;
  p.cursor = (index + 1) % p.known;
  p.context = 'phrase';
  p.gap = mobileReaction(person, p.motion);
}

function tap(p, pad, context, gap) {
  p.notes = [{ pad, at: p.next }];
  p.context = context;
  p.gap = Math.max(p.floor, gap);
}

// Both hands lift between volleys. One extra S after eight pairs uses the
// right thumb, so it must move off YEET and back under the normal reach rule.
function pair(p) {
  const { motion, style } = p;
  const lag = (Math.abs(motion() + motion() + motion() - 1.5) * 34) / tickMs;
  const left = motion() < 0.5;
  const cycle = (style.period * (0.84 + 0.32 * motion())) / tickMs;
  tap(p, left ? 'L' : 'R', 'mash', cycle - lag);
  p.notes[0].pair = true;
  p.notes.push({ pad: left ? 'R' : 'L', at: p.next + lag });
  p.kicks += 2;
}

function kick(p) {
  const { motion, hands, person, style } = p;
  const hz = person.rate * (1 - person.fatigue * hands.load());
  const gap = style.steady
    ? MOBILE_HZ / person.rate
    : ((0.86 + 0.28 * motion()) * MOBILE_HZ) / hz;
  if (style.steady || motion() > 0.035) p.side = 1 - p.side;
  tap(p, p.side ? 'R' : 'L', 'mash', gap);
  p.kicks++;
}

function blindPlan(p) {
  if (p.kicks >= 16) {
    p.kicks = 0;
    tap(p, 'S', 'special', MOBILE_HZ / p.person.rate);
  } else if (p.style.period) pair(p);
  else kick(p);
}

function noticedPlan(p, s) {
  const { hands, attention, person } = p;
  const view = attention.notice(
    mobileScreen(s, hands.now, false, false),
    hands.now,
    false,
  );
  // A player taking a break through a visible show needs to react again.
  if (view.busy) {
    if (p.style.pressBoss && view.phase === 'boss') return kick(p);
    p.busy = true;
    return;
  }
  if (p.busy) {
    p.busy = false;
    p.next = hands.now + mobileReaction(person, p.motion);
    return;
  }
  if (view.ready) {
    p.next = hands.now + mobileReaction(person, p.motion);
    tap(p, 'S', 'special', person.react * MOBILE_HZ);
    return;
  }
  const index = chooseMove(p, view);
  if (index >= 0) phrase(p, index);
  else kick(p);
}

function open(p) {
  p.next = p.hands.now + mobileReaction(p.person, p.motion);
  p.attention.resume(p.hands.now);
}

function plan(p, s) {
  p.position = 0;
  if (p.style.blind) return blindPlan(p);
  if (p.hands.now % p.person.frame) return;
  p.next = p.hands.now;
  noticedPlan(p, s);
}

function advance(p, s) {
  if (s.phase !== 'wave' && s.phase !== 'boss') {
    p.notes = null;
    p.next = null;
    p.busy = false;
    p.attention.breakAt ??= p.hands.now;
    return;
  }
  if (p.next === null) open(p);
  if (p.next > p.hands.now) return;
  if (!p.notes) plan(p, s);
  if (p.notes)
    while (deliver(p)) {
      // The second thumb can land during the same step.
    }
}

/** Each stop uses common motor draws across styles. Only combat phase, visible READY and public shows influence choices. */
export function effortPilot(
  style,
  { participant, level, known, attempt },
  onEdge,
) {
  const person = profile(style, participant);
  if (style.repeat > known) throw new Error('Unlearned repeat');
  const roll = (name) =>
    mobileStream('effort', participant, level, attempt, name);
  const p = {
    person,
    style,
    floor: (style.elite ? 65 : 83) / tickMs,
    motion: roll('motion'),
    score: roll('score'),
    mistake: roll('mistake'),
    attention: new MobileAttention(person, roll('sight')),
    known: Math.min(known, style.pages ?? known),
    cursor: 0,
    plans: 0,
    slips: 0,
    side: person.lead,
    kicks: 0,
    next: null,
  };
  const hands = new MobileThumbs(person, roll('hold'), (e) =>
    onEdge(e, p.partner),
  );
  p.hands = hands;
  return {
    sample(s, tick) {
      hands.advance(tick);
      advance(p, s);
      return hands.actions;
    },
    notice(e) {
      if (style.blind) return;
      if (e.type === 'special' && e.stage === 'fire' && e.footwork)
        p.attention.remember(e.footwork.code, hands.now, level - 1);
      if (e.type === 'switchTricks') p.attention.warn(e.code, hands.now);
    },
    free: () => hands.free(),
    totals: () => ({ plans: p.plans, slips: p.slips }),
  };
}
