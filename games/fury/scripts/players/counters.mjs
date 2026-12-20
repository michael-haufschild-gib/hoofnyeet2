import { oppositionLeft } from '../../src/sim/combat/charge.ts';
import { MOBILE_HZ } from './people.mjs';

/** All durations here count the real 120 Hz game steps. Outside-play delays are explicit. */
export function mobileCounts() {
  return {
    combat: 0,
    eligible: 0,
    downs: 0,
    L: 0,
    R: 0,
    P: 0,
    S: 0,
    paired: 0,
    connected: 0,
    perfect: 0,
    hurt: 0,
    whiff: 0,
    clang: 0,
    power: 0,
    regular: 0,
    regularPaid: 0,
    ready: 0,
    fan: 0,
    rest: 0,
    maxRest: 0,
    firstHit: null,
  };
}
function addSpecial(count, e) {
  if (e.stage === 'fire' && !e.footwork) count.regular++;
  if (e.stage === 'ready') count.ready++;
}
function addEvent(count, e) {
  if (e.type === 'kick' && e.grade === 'whiff') count.whiff++;
  if (e.type === 'clang') count.clang++;
  if (e.type === 'footwork') count.power++;
  if (e.type === 'hurt') {
    count.hurt++;
    count.firstHit ??= count.combat;
    if (e.fan) count.fan++;
  }
  if (e.type === 'special') addSpecial(count, e);
}

function archiveGap(entry) {
  if (entry.idle >= MOBILE_HZ) {
    const part = entry[entry.area];
    part.rest += entry.idle;
    part.maxRest = Math.max(part.maxRest, entry.idle);
    entry.gaps.push(entry.idle);
  }
  entry.idle = 0;
}

/** Split pressure by the phase the player saw when the tap became eligible. */
export function measureMobileStep(entry, s, actions, hands) {
  const part = entry[s.phase];
  if (entry.area !== s.phase) archiveGap(entry);
  entry.area = s.phase;
  if (s.phase !== 'wave' && s.phase !== 'boss') return;
  if (hands) archiveGap(entry);
  else entry.idle++;
  part.combat++;
  if (oppositionLeft(s)) part.eligible++;
  for (const action of actions)
    if (typeof action === 'object' && 'held' in action) part.paired++;
}

function updatePayment(entry, s, phase, clock) {
  const uses = s.tally.lastSpecial?.uses ?? 0;
  if (entry.uses >= uses) return;
  entry.uses = uses;
  phase.regularPaid++;
  const { boss, wave } = entry;
  clock.payments.push({
    level: entry.level,
    attempt: entry.attempt,
    phase: entry.area,
    tick: clock.tick,
    combat: clock.combat + wave.combat + boss.combat,
    eligible: clock.eligible + wave.eligible + boss.eligible,
  });
}

/** Preserve payments even in failed visits. A retry discards score, never the player's effort. */
export function measureMobileAfter(entry, s, events, clock) {
  const phase = entry[entry.area];
  if (entry.area !== 'wave' && entry.area !== 'boss') return;
  for (const e of events) {
    addEvent(phase, e);
    if (e.type === 'hurt')
      entry.damage.push({
        tick: clock.tick,
        actor: e.actor,
        uid: e.uid,
        side: e.side,
        phase: entry.area,
        remaining: e.hearts,
      });
    if (e.type === 'footwork') entry.acts.push(e.code);
  }
  phase.connected += s.tally.hits - entry.hits;
  phase.perfect += s.tally.perfects - entry.perfects;
  entry.hits = s.tally.hits;
  entry.perfects = s.tally.perfects;
  updatePayment(entry, s, phase, clock);
}

function finger() {
  return { held: false, down: null, peak: 0, window: [], closest: null };
}
function addDown(series, now) {
  if (series.down !== null) {
    const gap = now - series.down;
    series.closest = Math.min(series.closest ?? gap, gap);
  }
  series.down = now;
  series.window.push(now);
  while (series.window[0] <= now - MOBILE_HZ) series.window.shift();
  series.peak = Math.max(series.peak, series.window.length);
}

/** Inclusive physical effort, including both fingers in a chord and failed presses. */
export function mobileReceipt(onEdge) {
  const series = [finger(), finger(), finger()];
  const contexts = { mash: 0, timed: 0, phrase: 0, demolition: 0, special: 0 };
  let active = null,
    phase,
    level,
    attempt,
    ups = 0,
    cancelled = 0;
  function record(edge) {
    onEdge?.({
      ...edge,
      level,
      attempt,
      phase,
    });
    const hand = series[edge.hand];
    if (hand.held === edge.down) throw new Error('Unbalanced touch edge');
    hand.held = edge.down;
    if (!edge.down) {
      ups++;
      cancelled += Number(edge.cancel);
      return;
    }
    contexts[edge.context]++;
    addDown(hand, edge.tick);
    addDown(series[2], edge.tick);
    if (phase !== 'wave' && phase !== 'boss') return;
    const part = active[phase];
    part.downs++;
    part[edge.pad]++;
  }
  return {
    start: (row, s) => {
      active = row;
      phase = s.phase;
      level = s.stop + 1;
      attempt = s.checkpoint.tries + 1;
    },
    held: () => series[0].held || series[1].held,
    record,
    summary: () => ({
      contexts,
      ups,
      cancelled,
      peak: series.map((f) => f.peak),
      minSameThumbTicks: series.slice(0, 2).map((f) => f.closest),
    }),
  };
}

/** Convert cumulative pilot counters to a row per visit, including the losses. */
export function closeMobileVisit(row, clock, after) {
  archiveGap(row);
  for (const phase of [row.wave, row.boss]) {
    clock.combat += phase.combat;
    clock.eligible += phase.eligible;
  }
  row.meter = Object.fromEntries(
    Object.entries(after).map(([k, n]) => [k, n - (row.before[k] ?? 0)]),
  );
  row.meter.earned = after.earned;
  row.meter.known = after.known;
  row.meter.load = after.load;
  row.meter.familiarFraction = after.earned ? after.known / after.earned : null;
  row.endTick = clock.tick;
  for (const k of ['before', 'hits', 'perfects', 'uses', 'area', 'idle'])
    delete row[k];
}
