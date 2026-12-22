import { launchDistribution } from './metrics.mjs';

function limit(
  result,
  key,
  observed,
  budget,
  aggregate = 'max',
  policy = 'limit',
) {
  if (!Number.isFinite(observed) || !Number.isFinite(budget)) {
    result.reasons.push(key);
    return;
  }
  result.checks.push({
    key,
    observed,
    budget,
    aggregate,
    strict: policy === 'strict',
    stretch: policy === 'stretch',
    over: policy === 'strict' ? observed >= budget : observed > budget,
  });
}

function firstFarm(out, sample) {
  const { title, control } = sample.album;
  limit(out, 'titleCodeBody', title?.sizes.code?.shippingBody, 250 * 1024);
  limit(out, 'controlCodeBody', control?.sizes.code?.shippingBody, 900 * 1024);
  limit(
    out,
    'controlWire',
    control?.shippingBody,
    3 * 1024 * 1024,
    'max',
    'stretch',
  );
}

function openingLimits(out, sample, net, period) {
  const { ms, cache, scriptedHitTick } = sample;
  if (cache === 'cold' && net === 'fast') {
    limit(out, 'titleMs', ms.title, 1200, 'p95');
    limit(out, 'controlMs', ms.control, 3000, 'p95');
    if (sample.source === 'recording' && scriptedHitTick)
      limit(
        out,
        'hitMs',
        ms.hitPresented,
        3000 + (1000 * scriptedHitTick) / sample.simHz + period,
        'p95',
      );
  }
  if (cache === 'warm')
    limit(out, 'titleToControlMs', ms.titleToControl, 400, 'p95');
  if (sample.name === 'death-stop08')
    limit(out, 'againMs', ms.again, 200, 'p95');
  if (sample.name === 'live') limit(out, 'resumeMs', ms.resume, 500, 'p95');
  if (cache === 'cold' && ['first', 'live'].includes(sample.name))
    firstFarm(out, sample);
}

function pacingLimits(out, sample, { hz, displayHz = hz }, period) {
  const { all, first10 } = sample.frames;
  if (all.frames > 1) {
    limit(out, 'raf95Ms', all.intervalMs.p95, 1.1 * period);
    limit(out, 'raf99Ms', all.intervalMs.p99, 1.5 * period);
    limit(out, 'missedPercent', all.missedPercent, 1, 'max', 'strict');
    if (hz === 60 || hz === 120)
      limit(out, 'main95Ms', all.mainMs.p95, 480 / hz);
  } else out.reasons.push('gameplay frames');
  if (!first10.complete) out.reasons.push('first ten seconds');
  if (hz < 60) out.reasons.push('below 60 Hz');
  if (sample.source === 'live')
    limit(
      out,
      'input95Ms',
      sample.input.live.nextFrameMs.p95,
      3000 / displayHz,
    );
  limit(out, 'music95Ms', sample.clock.errorMs.p95, 15);
}

function inspect(sample, options) {
  const out = { checks: [], reasons: [] };
  const period = 1000 / options.hz;
  openingLimits(out, sample, options.net, period);
  pacingLimits(out, sample, options, period);
  if (
    !Number.isFinite(sample.ms.scheduled) ||
    !Number.isFinite(sample.ms.onsetEstimate)
  )
    out.reasons.push('music schedule');
  for (const line of ['audio', 'encodedAudio', 'gpu', 'imageCopies']) {
    const claim = sample.memory[line];
    limit(out, line + 'Peak', claim?.peak, claim?.cap);
  }
  return out;
}

function distributions(values) {
  const columns = new Map();
  for (const row of values)
    for (const [key, value] of Object.entries(row)) {
      if (!columns.has(key)) columns.set(key, []);
      columns.get(key).push(value);
    }
  return Object.fromEntries(
    [...columns].map(([key, column]) => [key, launchDistribution(column)]),
  );
}

// Launch targets describe p95 across starts. Each pacing value already
// describes a whole trial. One memory overrun or missed-slot breach matters.
function aggregateChecks(limits) {
  const checks = {};
  for (const [key, items] of limits) {
    const stats = launchDistribution(items.map((x) => x.observed));
    const { budget, aggregate, strict, stretch } = items[0];
    const over = items.filter((x) => x.over).length;
    const missed = aggregate === 'p95' ? stats.p95 > budget : over > 0;
    checks[key] = {
      ...stats,
      budget,
      aggregate,
      strict,
      stretch,
      over,
      failed: missed && !stretch,
    };
  }
  if (checks.input95Ms) checks.input95Ms.proxy = 'event-to-next-stage-start';
  return checks;
}

function summarize(rows, opts) {
  const limits = new Map(),
    incomplete = [],
    errors = [],
    times = [];
  const absent = Math.max(0, opts.runs - rows.length);
  let missing = absent;
  for (const row of rows) {
    if (row.errors.length) {
      errors.push({ id: row.id, errors: row.errors });
      continue;
    }
    times.push(row.ms);
    const { checks, reasons } = inspect(row, opts);
    for (const check of checks) {
      const items = limits.get(check.key) ?? [];
      items.push(check);
      limits.set(check.key, items);
    }
    missing += row.missing.length + reasons.length;
    if (row.missing.length || reasons.length)
      incomplete.push({ id: row.id, reasons, resources: row.missing });
  }
  const checks = aggregateChecks(limits);
  return {
    expected: opts.runs,
    samples: rows.length,
    absent,
    errors,
    incomplete,
    missing,
    above: Object.keys(checks).filter((key) => checks[key].failed),
    stretch: Object.keys(checks).filter(
      (key) => checks[key].stretch && checks[key].over > 0,
    ),
    ms: distributions(times),
    checks,
  };
}

/** Count every requested start, including the warm half lost after a failed cold start. */
export function profileSummary(rows, opts) {
  const groups = Map.groupBy(rows, (row) => row.name + '/' + row.cache);
  const caches = opts.cache === 'pair' ? ['cold', 'warm'] : [opts.cache];
  for (const name of opts.names)
    for (const cache of caches) {
      const key = name + '/' + cache;
      if (!groups.has(key)) groups.set(key, []);
    }
  return Object.fromEntries(
    [...groups].map(([key, group]) => [key, summarize(group, opts)]),
  );
}
