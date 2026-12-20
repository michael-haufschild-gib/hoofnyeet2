import { hashSeed } from '../../../../packages/core/src/index.ts';
import { InputChords } from '../../../../packages/platform/src/index.ts';
import { FURY_CHORDS } from '../../src/input.ts';
import { defaultFurySave } from '../../src/save/save.ts';
import { furySim } from '../../src/sim/def.ts';
import { powerAvailable, powerCount } from '../../src/sim/types/footwork.ts';
import { planRun, optionsFor } from '../../src/ui/selection.ts';
import { blindPresses } from './hands.mjs';

const HZ = furySim.hz;

function edges(downs) {
  const events = [];
  for (const { pad, slot, received, holdMs } of downs) {
    events.push({ at: received, slot, pad });
    events.push({ at: received + holdMs, slot });
  }
  return events.sort((a, b) => a.at - b.at);
}

function mapEdge(chords, { at, slot, pad }) {
  const actions = [];
  if (pad) {
    const cancel = chords.interruption(at);
    if (cancel !== undefined) actions.push(cancel);
    actions.push(chords.press(slot, pad === 'S' ? 'sDown' : pad, at));
  } else {
    const up = chords.release(slot);
    if (up !== undefined) actions.push(up);
  }
  return { at, actions, down: !!pad };
}

/** Apply real press, interruption and release rules at browser timestamps. */
export function blindEdges(downs) {
  const chords = new InputChords(FURY_CHORDS);
  return edges(downs).map((edge) => mapEdge(chords, edge));
}

/** Bin the stamped edges as an unstalled Runner would. Keep the order within each tick. */
export function blindActions(downs) {
  const ticks = [];
  for (const { at, actions, down } of blindEdges(downs)) {
    const tick = Math.max(1, Math.ceil((at / 1000) * HZ));
    const row = (ticks[tick] ??= { downs: 0, actions: [] });
    if (down) row.downs++;
    row.actions.push(...actions);
  }
  return ticks;
}

function record(stats, seen, ev) {
  if (ev.type === 'footwork') {
    stats.paid++;
    seen.add(ev.code);
  }
  if (ev.type === 'special' && ev.stage === 'fire') {
    if (ev.footwork) stats.performed++;
    else stats.gold++;
  }
  if (ev.type === 'super') stats.auto++;
  if (ev.type === 'hurt') stats.hurts++;
}

function countPresses(stats, phase, row) {
  if (phase !== 'wave' && phase !== 'boss') return;
  stats.combatTicks++;
  stats.downs += row?.downs ?? 0;
  if (phase === 'boss') stats.bossTicks++;
}

/** A blind attempt gets only the tape. Damage, phases and receipts are outputs. */
export function playBlind(options, tape) {
  const events = [];
  const s = furySim.create(structuredClone(options), events);
  const stats = {
    hurts: 0,
    bossTicks: 0,
    combatTicks: 0,
    downs: 0,
    paid: 0,
    performed: 0,
    gold: 0,
    auto: 0,
  };
  const seen = new Set();
  const empty = [];
  for (let tick = 1; tick <= 120 * HZ; tick++) {
    const row = tape[tick];
    countPresses(stats, s.phase, row);
    events.length = 0;
    furySim.step(s, row?.actions ?? empty, events);
    for (const event of events) record(stats, seen, event);
    if (s.phase === 'clear' || s.phase === 'dead') break;
  }
  const cleared = s.phase === 'clear';
  const timeout = !cleared && s.phase !== 'dead';
  return {
    state: s,
    result: { ...stats, distinct: seen.size, cleared, timeout, ticks: s.step },
    again: {
      seed: s.seed,
      feats: s.feats,
      resume: s.checkpoint,
      retry: 'death',
    },
  };
}

function attempt(tapes, entry) {
  let options = entry;
  const trials = [];
  for (const tape of tapes) {
    const { result, again } = playBlind(options, tape);
    trials.push(result);
    if (result.cleared || result.timeout) break;
    options = again;
  }
  return trials;
}

function free(level, seed) {
  const save = defaultFurySave();
  return optionsFor(planRun({ freeLevel: level }, save, seed), save);
}

/** Use the same legal book and the same recordings across every course in the comparison. */
export function blindEntries(level, courses, sample = 'tour') {
  return Array.from({ length: courses }, (_, index) =>
    free(level, hashSeed('blind/' + sample + '/' + index)),
  );
}

function eligible(entry, moves) {
  const { seed, resume } = entry;
  const stop = resume?.stop ?? 0;
  const available = powerCount(seed, stop);
  if (!powerAvailable(stop) || resume.tries || resume.pending !== undefined)
    throw new Error('Expected a fresh POWER combat start');
  if (moves.some((id) => !Number.isInteger(id) || id < 1 || id > available))
    throw new Error('Selected POWER route not earned on every seed');
}

/** Cross identical physical recordings with independently seeded game starts. */
export function blindTrials(
  entries,
  style,
  people,
  attempts = 1,
  sample = 'tour',
) {
  for (const entry of entries) eligible(entry, style.moves);
  const rows = [];
  for (let person = 0; person < people; person++) {
    const tapes = Array.from({ length: attempts }, (_, index) =>
      blindActions(blindPresses(style, person, index, sample)),
    );
    for (const entry of entries) {
      const trials = attempt(tapes, entry);
      rows.push({ person, seed: entry.seed, trials });
    }
  }
  return rows;
}
