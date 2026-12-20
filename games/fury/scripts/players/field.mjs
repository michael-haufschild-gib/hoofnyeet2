import { MOBILE_HZ } from './people.mjs';

function add(bins, value) {
  bins[value] = (bins[value] ?? 0) + 1;
}

function countVisit(bins, row) {
  const level = (bins.levels[row.level] ??= {
    firsts: 0,
    entries: 0,
    firstWins: 0,
    clears: 0,
    waveDeaths: 0,
    bossDeaths: 0,
    attemptsAtWin: {},
  });
  level.entries++;
  if (row.attempt === 1) level.firsts++;
  if (row.exit === 'clear') {
    level.clears++;
    if (row.attempt === 1) level.firstWins++;
    add(level.attemptsAtWin, row.attempt);
  }
  if (row.exit === 'dead')
    level[row.boss.combat ? 'bossDeaths' : 'waveDeaths']++;
}

function paymentBins(bins, c) {
  let last;
  for (const payment of c.clock.payments) {
    if (last) {
      add(bins.eligibleGaps, payment.eligible - last.eligible);
      add(bins.combatGaps, payment.combat - last.combat);
    } else add(bins.firstCharge, payment.eligible);
    last = payment;
  }
  add(bins.unfinishedCharge, c.clock.eligible - (last?.eligible ?? 0));
}

function histogram(careers) {
  const bins = {
    through: {},
    firstDeath: {},
    longestClean: {},
    failures: {},
    levels: {},
    eligibleGaps: {},
    combatGaps: {},
    firstCharge: {},
    unfinishedCharge: {},
  };
  for (const c of careers) {
    for (const row of c.attempts) countVisit(bins, row);
    add(bins.through, c.through);
    add(bins.firstDeath, c.firstDeath ?? 'censored');
    add(bins.longestClean, c.longestClean);
    add(bins.failures, c.deaths);
    paymentBins(bins, c);
  }
  return bins;
}

const sum = (xs, pick) => xs.reduce((a, x) => a + pick(x), 0);
const ratio = (n, d) => (d ? Math.round((n / d) * 1000) / 1000 : null);
function stats(careers) {
  const m = careers.map((c) => c.totals);
  const attempts = careers.flatMap((c) => c.attempts);
  const rounds = attempts.flatMap((row) => [row.wave, row.boss]);
  const totals = (k) => sum(m, (x) => x[k]);
  const played = (k) => sum(rounds, (x) => x[k]);
  const eligible = sum(careers, (x) => x.clock.eligible);
  return {
    participants: new Set(careers.map((c) => c.person.participant)).size,
    careers: careers.length,
    losses: sum(careers, (c) => c.deaths),
    elapsedSeconds: sum(careers, (c) => c.clock.tick) / MOBILE_HZ,
    firstWins: sum(attempts, (row) =>
      Number(row.attempt === 1 && row.exit === 'clear'),
    ),
    firsts: sum(attempts, (row) => Number(row.attempt === 1)),
    bossHurts: sum(attempts, (row) => row.boss.hurt),
    waveHurts: sum(attempts, (row) => row.wave.hurt),
    physicalDowns: sum(careers, (c) => c.controls.ups),
    menuTaps: sum(careers, (c) => c.clock.menuTaps),
    completions: sum(careers, (x) => Number(x.outcome === 'complete')),
    activeSeconds: played('combat') / MOBILE_HZ,
    eligibleSeconds: eligible / MOBILE_HZ,
    eligiblePerPayment: ratio(eligible, played('regularPaid') * MOBILE_HZ),
    actions: played('downs'),
    liveRate: ratio(played('downs') * MOBILE_HZ, played('combat')),
    restedFraction: ratio(played('rest'), played('combat')),
    connected: played('connected'),
    perfect: played('perfect'),
    kickAccuracy: ratio(played('perfect'), played('connected')),
    timedInputFraction: ratio(totals('timed'), totals('cued')),
    planned: totals('plans'),
    chained: totals('chained'),
    entered: totals('entered'),
    recognised: totals('correct'),
    interrupted: totals('unfinished'),
    available: totals('cued'),
    timed: totals('timed'),
    paid: totals('paid'),
    enteredAccuracy: ratio(totals('correct'), totals('entered')),
    planAccuracy: ratio(totals('correct'), totals('plans')),
    fired: totals('gold'),
    spent: played('regularPaid'),
  };
}

function group(careers) {
  const summary = stats(careers);
  const bins = histogram(careers);
  const gaps = Object.entries(bins.eligibleGaps);
  const seconds =
    sum(gaps, ([ticks, count]) => Number(ticks) * count) / MOBILE_HZ;
  const intervals = sum(gaps, ([, n]) => n);
  const under = sum(gaps, ([ticks, n]) =>
    Number(ticks) < 10 * MOBILE_HZ ? n : 0,
  );
  return {
    ...summary,
    paymentGaps: intervals,
    meanEligibleGap: ratio(seconds, intervals),
    underTenSeconds: under,
    bins,
  };
}

/** Histograms include each observed count. Gaps use ticks to avoid rounding a boundary. */
export function mobileField(careers) {
  const groups = {};
  for (const c of careers) (groups[c.person.cohort] ??= []).push(c);
  return Object.fromEntries(
    Object.entries(groups).map(([name, rows]) => [name, group(rows)]),
  );
}

/** A short status per cohort. Full visit and hand receipts stay in the data file. */
export function mobileReport(field) {
  const lines = [];
  for (const [name, g] of Object.entries(field)) {
    const distribution = JSON.stringify(g.bins.through);
    const gap = g.paymentGaps
      ? g.meanEligibleGap +
        's (' +
        g.underTenSeconds +
        '/' +
        g.paymentGaps +
        ' under 10s)'
      : 'no complete interval';
    lines.push(
      `${name} ${g.completions}/${g.careers} careers complete, levels cleared ${distribution}`,
    );
    lines.push(
      `  First tries ${g.firstWins}/${g.firsts} won, ${g.losses} total losses, ${g.actions} combat taps at ${g.liveRate}/s`,
    );
    lines.push(
      `  SPECIAL ${g.spent}/${g.fired} paid, mean eligible gap ${gap}`,
    );
    lines.push(
      `  PERFECT ${g.perfect}/${g.connected}, timed ${g.timed}/${g.available} available cues`,
    );
    lines.push(
      `  POWER ${g.planned} started, ${g.chained} during another POWER, ${g.interrupted} cut short, ${g.recognised}/${g.entered} completed phrases recognised, ${g.paid} paid`,
    );
  }
  return lines.join('\n');
}
