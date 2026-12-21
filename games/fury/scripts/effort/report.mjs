import { MOBILE_HZ } from '../players/people.mjs';

const left = (r) => r.L + r.P;
const right = (r) => r.R + r.S;
const downs = (r) => left(r) + right(r);
const won = (r) => r.exit === 'clear';
const sum = (rows, pick) => rows.reduce((n, row) => n + pick(row), 0);
const ratio = (n, d) => (d ? Math.round((100 * n) / d) / 100 : null);
const mean = (rows, pick) => ratio(sum(rows, pick), rows.length);

function peak(rows, field, seconds) {
  return [0, 1, 2].map(
    (i) => rows.reduce((max, r) => Math.max(max, r[field][i]), 0) / seconds,
  );
}

function effort(rows) {
  const seconds = sum(rows, (r) => r.ticks) / MOBILE_HZ;
  return {
    left: sum(rows, left),
    right: sum(rows, right),
    special: sum(rows, (r) => r.S),
    power: sum(rows, (r) => r.P),
    plannedPairs: sum(rows, (r) => r.pairs),
    joined: sum(rows, (r) => r.joined),
    downsPerSec: ratio(sum(rows, downs), seconds),
    peakOne: peak(rows, 'peak', 1),
    peakFive: peak(rows, 'five', 5),
    freePct: ratio(
      sum(rows, (r) => r.freeMs),
      10 * seconds,
    ),
    restPct: ratio(
      sum(rows, (r) => r.restMs),
      10 * seconds,
    ),
    rests: sum(rows, (r) => r.rests),
    coverFreePct: ratio(
      100 * sum(rows, (r) => r.handsOffCovered),
      MOBILE_HZ * seconds,
    ),
    knocks: sum(rows, (r) => r.hurt),
    hearts: sum(rows, (r) => r.lost),
  };
}

function receipts(rows) {
  const launches = sum(rows, (r) => r.launches);
  const ready = sum(rows, (r) => r.ready);
  const empty = sum(rows, (r) => r.empty);
  return {
    plans: sum(rows, (r) => r.plans),
    slips: sum(rows, (r) => r.slips),
    launches,
    ready,
    empty,
    other: launches - ready - empty,
    paid: sum(rows, (r) => r.paid),
    switches: sum(rows, (r) => r.switch),
    targets: sum(rows, (r) => r.hits),
    ordinary: sum(rows, (r) => r.gold),
    ordinaryPaid: sum(rows, (r) => r.spent),
  };
}

function finish(rows) {
  return {
    count: rows.length,
    left: mean(rows, left),
    right: mean(rows, right),
    downs: mean(rows, downs),
    seconds: mean(rows, (r) => r.steps / MOBILE_HZ),
    waves: mean(rows, (r) => r.wave / MOBILE_HZ),
    boss: mean(rows, (r) => (r.ticks - r.wave) / MOBILE_HZ),
    pulled: mean(rows, (r) => r.pulledMs / 1000),
    knocks: mean(rows, (r) => r.hurt),
    restSeconds: mean(rows, (r) => r.restMs / 1000),
    longestRest: mean(rows, (r) => r.longestMs / 1000),
  };
}

function line(panel, name) {
  const first = panel.map((d) => d.visits[name][0]);
  const all = panel.flatMap((d) => d.visits[name]);
  const complete = panel.filter((d) => won(d.visits[name].at(-1)));
  return {
    entries: panel.length,
    cleared: complete.length,
    attempts: all.length,
    timeout: all.filter((r) => r.exit === 'timeout').length,
    totalDowns: sum(all, downs),
    downsToClear: mean(complete, (d) => sum(d.visits[name], downs)),
    firstAttempt: effort(first),
    firstMoves: receipts(first),
    firstClear: finish(first.filter(won)),
  };
}

/** Only paired first clears can supply time saved. Death is not a fast finish. */
export function matchedEffort(panel, reference, name) {
  const both = panel.filter(
    (d) => won(d.visits[reference][0]) && won(d.visits[name][0]),
  );
  const compare = (pick) =>
    mean(both, (d) => pick(d.visits[reference][0]) - pick(d.visits[name][0]));
  return {
    count: both.length,
    savedDowns: compare(downs),
    savedSeconds: compare((r) => r.steps / MOBILE_HZ),
    savedWave: compare((r) => r.wave / MOBILE_HZ),
    savedBoss: compare((r) => (r.ticks - r.wave) / MOBILE_HZ),
    addedRest: compare((r) => -r.restMs / 1000),
    addedPull: compare((r) => -r.pulledMs / 1000),
  };
}

/** First-attempt pressure includes deaths. Clear-only means and retry totals remain separate. */
export function effortReport(panel, names) {
  const reference = names.includes('feel') ? 'feel' : names[0];
  const summary = {};
  for (const name of names)
    summary[name] = {
      ...line(panel, name),
      reference,
      paired: matchedEffort(panel, reference, name),
    };
  return summary;
}
