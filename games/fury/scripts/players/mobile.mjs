import { powerAvailable } from '../../src/sim/types/footwork.ts';
import { FOOTWORK } from '../../src/sim/footwork.ts';
import { mobileScreen, mobileDoor } from './screen.mjs';
import { mobilePerson, mobileStream, MOBILE_HZ } from './people.mjs';
import { MobileThumbs } from './thumbs.mjs';
import { mobilePhrase } from './phrases.mjs';
import { MobilePulse } from './pulse.mjs';
import { MobilePacing, MobileRotation, nextMobilePage } from './rotate.mjs';
import { MobileSetlist } from './setlist.mjs';
import { MobileAttention, mobileReaction } from './attention.mjs';
import { MobileTiming } from './timing.mjs';

function familiar(person, earned) {
  if (person.knows === 0) return 0;
  if (person.knows > 1) return Math.min(person.knows, earned);
  return Math.ceil(earned * person.knows);
}

function pauseWhenBusy(s, person) {
  if (!s.busy) return false;
  if (person.cohort === 'supercasual') return false;
  if (person.paced && s.power) return true;
  return person.cohort !== 'speedrunner' || s.phase !== 'boss';
}

function recorder() {
  return {
    plans: 0,
    chained: 0,
    slips: 0,
    errant: 0,
    entered: 0,
    correct: 0,
    wrong: 0,
    paid: 0,
    switches: 0,
    unfinished: 0,
    gold: 0,
    accidental: 0,
    readyTaps: 0,
    lookups: 0,
  };
}

function dropPlan(p) {
  if (p.plan) p.stats.unfinished++;
  if (p.rotation) p.waiting = null;
  p.plan = null;
  p.ready = null;
  p.open = null;
  p.playing = false;
  p.follow = false;
}

function leaveEntry(p, throughVerdict = false) {
  dropPlan(p);
  // During a live verdict the winning thumb still has to lift.
  if (!throughVerdict) p.hands.clear();
  p.timing.reset();
}

function resetEntry(p, s) {
  leaveEntry(p);
  p.hands.arena = powerAvailable(s.stop)
    ? p.hands.pads.arena
    : p.hands.pads.early;
  p.rotation?.enter(s.stop, s.opener);
  p.sight?.reset(p.stop === s.stop);
  p.waiting = null;
  p.earned = s.earned;
  p.known = familiar(p.person, p.earned);
  const tip = s.tip;
  if (tip !== undefined && p.known) {
    p.stats.lookups++;
    p.cursor = tip;
  }
  p.stop = s.stop;
  p.action = mobileStream(p.id, 'motion', s.stop, s.tries);
  p.score = mobileStream(p.id, 'score', s.stop, s.tries);
  p.mistake = mobileStream(p.id, 'errors', s.stop, s.tries);
}

function canFollow(p, s) {
  return p.person.chain && s.power && (!p.person.paced || p.follow);
}

function beginPhrase(p, s, tick) {
  if (!p.known || (s.busy && !canFollow(p, s))) return false;
  if (tick < p.nextMove || !p.hands.free()) return false;
  const index = p.rotation?.changing
    ? p.rotation.choose(p.known, p.cursor, s.resting)
    : nextMobilePage(p.known, p.cursor, s.resting);
  if (index < 0) return false;
  p.plan = mobilePhrase(
    index,
    tick,
    s.beat,
    p.person,
    p.score,
    p.hands.load(),
    p.mistake,
  );
  p.plan.chained = s.power;
  p.plan.lag = 0;
  p.follow = false;
  p.stats.plans++;
  if (s.power) p.stats.chained++;
  if (p.plan.slip) p.stats.slips++;
  p.onPlan?.({
    tick,
    stop: s.stop,
    chained: s.power,
    code: p.plan.code,
    index,
    slip: p.plan.slip,
  });
  return true;
}

function pressNote(p, note, next) {
  const together = p.together && note.pair;
  if (together && !p.hands.available(next.pad)) return false;
  const at =
    together && p.person.stamped
      ? Math.max(note.at, p.hands.reach(next.pad))
      : note.at;
  return p.hands.press(note.pad, 'phrase', together && p.person.pinch, at);
}

function playNote(p, tick) {
  const a = p.plan;
  const note = a.notes[a.cursor];
  if (note.at > tick) return false;
  const paired = a.notes[a.cursor - 1]?.pair;
  if (p.person.setlist && !paired && !p.hands.free()) return false;
  const next = a.notes[a.cursor + 1];
  if (!pressNote(p, note, next)) return false;
  // The frame control shifts one note. Stamped fingers carry that slip through
  // the entire phrase so two later solo presses cannot collapse into a pair.
  if (next) {
    const delay = p.hands.edgeAt - note.at;
    a.lag = p.person.stamped ? a.lag + delay : delay;
    next.at += a.lag;
  }
  if (note.error) p.stats.errant++;
  a.cursor++;
  return true;
}

function playPhrase(p, tick) {
  const a = p.plan;
  while (a.cursor < a.notes.length) {
    if (!playNote(p, tick)) return;
  }
  p.stats.entered++;
  p.waiting = a;
  p.plan = null;
  p.open = tick + p.person.snap(19 + 13 * p.action());
  const min = p.person.cohort === 'regular' ? 2 : 0.16;
  p.nextMove = Math.max(p.open, tick + min * MOBILE_HZ);
}

function reaction(p) {
  if (p.sight) return mobileReaction(p.person, p.look);
  return p.person.snap(MOBILE_HZ * p.person.react * (0.78 + 0.49 * p.action()));
}

function spendGold(p, tick) {
  if (p.hands.press('S', 'special')) {
    p.stats.readyTaps++;
    p.ready = null;
    p.waiting = null;
    p.open = tick + p.person.snap(14 + p.action() * 10);
  }
}

function recallMiss(p) {
  // The normal wait after S exceeds its release window. A fire or SWITCH banner
  // already cleared waiting. A cut-off phrase never entered this branch.
  if (!p.rotation || !p.waiting) return;
  if (p.rotation.silence(p.waiting.index)) p.stats.diversions++;
  p.waiting = null;
}

function respond(p, s, tick) {
  if (!s.ready) p.ready = null;
  else if (p.ready === null) p.ready = tick + reaction(p);
  if (p.plan) {
    playPhrase(p, tick);
    return;
  }
  if (tick < p.open) return;
  recallMiss(p);
  if (p.ready !== null && tick >= p.ready) return spendGold(p, tick);
  if (p.ready === null && beginPhrase(p, s, tick)) {
    playPhrase(p, tick);
    return;
  }
  if (pauseWhenBusy(s, p.person)) return;
  if (p.timing.answer(tick, p.hands)) return;
  p.pulse.pulse(tick, p.hands);
}

function playFrame(p, s, tick) {
  if (s.phase !== 'wave' && s.phase !== 'boss') {
    dropPlan(p);
    p.timing.reset();
    if (s.phase === 'demolition') p.pulse.demolition(s.side, tick, p.hands);
    return;
  }
  if (p.open === null) {
    p.open = tick + reaction(p);
    p.nextMove = p.open;
    p.pulse.reset(p.open);
  }
  const busy = !!s.busy;
  if (!busy && p.playing && p.known) {
    const rest = p.person.cohort === 'enthusiast' ? 62 : 14;
    p.open = Math.max(p.open, tick + rest + p.action() * 8);
  }
  p.playing = busy;
  p.timing.listen(s.rings, tick);
  respond(p, s, tick);
}

function remember(p, event) {
  const waiting = p.waiting;
  p.waiting = null;
  if (!event.footwork) {
    p.stats.gold++;
    if (waiting || p.plan) p.stats.accidental++;
    return;
  }
  const { code } = event.footwork;
  if (waiting?.code === code) p.stats.correct++;
  else p.stats.wrong++;
  p.cursor = FOOTWORK.findIndex((x) => x.code === code) + 1;
  p.rotation?.seen(p.cursor - 1);
  p.sight?.remember(code, p.hands.now, p.stop);
  // One follow-up at most. Tired hands sit out the show, even during a boss.
  p.follow = !!waiting && !waiting.chained && p.hands.load() < 0.8;
  // Wait to recognise the show before committing to another page.
  if (p.person.chain && p.known > 1)
    p.nextMove = Math.max(p.nextMove, p.hands.now + reaction(p));
}

function observe(p, events) {
  for (const event of events) {
    if (event.type === 'footwork') p.stats.paid++;
    if (event.type === 'switchTricks') {
      p.stats.switches++;
      p.sight?.warn(event.code, p.hands.now);
      p.cursor++;
      p.waiting = null;
    }
    if (event.type === 'special' && event.stage === 'fire') remember(p, event);
  }
}

function rotation(person, adapt) {
  const setlist = person.setlist ? new MobileSetlist() : null;
  if (person.paced) return new MobilePacing(setlist);
  if (setlist) return setlist;
  return person.cohort === 'speedrunner' && adapt ? new MobileRotation() : null;
}

function sampleFrame(p, s, tick) {
  const view = mobileScreen(s, tick, p.person.sight === 'rings', !p.sight);
  p.sight?.notice(view, tick, !!p.plan);
  playFrame(p, view, tick);
}

function advancePlayer(p, s, tick) {
  p.hands.advance(tick);
  if (tick % p.person.frame === 0) sampleFrame(p, s, tick);
  else if (
    p.person.stamped &&
    p.plan &&
    (s.phase === 'wave' || s.phase === 'boss')
  )
    playPhrase(p, tick);
  return p.hands.actions;
}

function readGuide(person, options) {
  if (person.cohort !== 'speedrunner' || options.fromMemory) return;
  if (options.guide && person.setlist) return 'book';
  if (options.guide || person.sight !== 'feel') return 'pause';
}

/** Sample the physical player once before every live sim step. Ticks remain monotonic across deaths. */
export function createMobilePilot(options) {
  const person = mobilePerson({ participant: 0, hz: 60, ...options });
  const id = [options.seed, person.cohort, person.participant].join('/');
  const run = (role) => mobileStream(id, role);
  const trained = person.cohort === 'speedrunner';
  const feel = person.sight === 'feel';
  const guide = readGuide(person, options);
  const reset = (s) => resetEntry(p, mobileDoor(s, guide, options.unlocked));
  const p = {
    id,
    person,
    stats: recorder(),
    rotation: rotation(person, options.adapt),
    look: run('response'),
    sight: feel ? new MobileAttention(person, run('sight')) : null,
    together: person.paced || (trained && (options.together || person.setlist)),
    cursor: 0,
    onPlan: options.onPlan,
    pulse: new MobilePulse(person, run('pulse')),
    timing: new MobileTiming(person, run('rings')),
    hands: new MobileThumbs(person, run('hands'), options.onEdge),
  };
  if (p.rotation) p.stats.diversions = 0;
  return {
    person,
    lookupTaps: guide === 'book' ? 4 : 2,
    reset,
    sample(s, tick) {
      if (s.stop !== p.stop && s.phase !== 'demolition') reset(s);
      return advancePlayer(p, s, tick);
    },
    observe: (events) => observe(p, events),
    release: (throughVerdict) => leaveEntry(p, throughVerdict),
    totals: () => ({
      ...p.stats,
      ...p.timing.totals,
      ...p.sight?.totals,
      earned: p.earned,
      known: p.known,
      load: p.hands.load(),
    }),
  };
}
