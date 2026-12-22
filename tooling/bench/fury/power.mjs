import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { benchDirectory, writeBench } from './output.mjs';

const CONDITIONS = [
  'target',
  'device',
  'runtime',
  'source',
  'powerMode',
  'log',
  'network',
  'startThermal',
  'brightnessPercent',
  'volumePercent',
  'hz',
  'displayHz',
];
const HIDDEN = ['frames', 'audio', 'requests'];
const MINUTES = 20;
const HZ = 60;
const percent = (key, value) => numeric(key, value, 0, 100);

function numeric(field, value, low = 0, high = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(value) || value < low || value > high)
    throw new Error(field + ' is outside the measurement range');
  return value;
}

function count(field, value) {
  if (!Number.isSafeInteger(value))
    throw new Error(field + ' must be an integer');
  return numeric(field, value);
}

function name(key, value) {
  if (typeof value !== 'string' || !value.trim())
    throw new Error(key + ' must identify the recording');
  return value.trim();
}

function setting(key, value) {
  if (key === 'hz') return value;
  if (key === 'displayHz') return numeric(key, value, HZ, 1000);
  return key.endsWith('Percent') ? percent(key, value) : name(key, value);
}

function controls(record) {
  if (record?.version !== 2)
    throw new Error(
      'Expected a version 2 power capture with measured displayHz',
    );
  if (record.profiling !== false)
    throw new Error('Disable profiling before measuring energy');
  if (record.hz !== HZ) throw new Error('Use hz 60 for the matched power test');
  return settings(record);
}

function settings(record) {
  if (!['external-meter', 'energy-counter'].includes(record.source))
    throw new Error('Set source to external-meter or energy-counter');
  if (!['android', 'ios', 'web', 'desktop', 'roblox'].includes(record.target))
    throw new Error('Unrecognized target');
  name('build', record.build);
  return Object.fromEntries(
    CONDITIONS.map((key) => [key, setting(key, record[key])]),
  );
}

function minute(row, base) {
  if (typeof row?.throttled !== 'boolean')
    throw new Error('Report throttled for each minute');
  return {
    joulesAboveStatic: row.joules - base,
    frames: count('frames', row.frames),
    missed: count('missed', row.missed),
    cpuPercent: percent('cpuPercent', row.cpuPercent),
    gpuPercent: percent('gpuPercent', row.gpuPercent),
    temperatureC: numeric('temperatureC', row.temperatureC, -273.15),
    throttled: row.throttled,
  };
}

function interval(label, record) {
  return [
    numeric(label + '.joules', record?.joules, Number.EPSILON),
    numeric(label + '.seconds', record?.seconds, Number.EPSILON),
  ];
}

// Put the recorded decimal readings on one integer scale per trial. Keep
// rates as fractions through subtraction, ordering and the two limit checks.
function scaled(values) {
  const terms = values.map((value) => {
    const [coefficient, exponent] = value.toExponential().split('e');
    const digits = coefficient.replace('.', '');
    return {
      units: BigInt(digits),
      power: Number(exponent) + 1 - digits.length,
    };
  });
  const lowest = Math.min(...terms.map((term) => term.power));
  return terms.map(({ units, power }) => units * 10n ** BigInt(power - lowest));
}

function fraction([n, d]) {
  return Number(n / d) + Number(n % d) / Number(d);
}

function ratesFor(trial) {
  const [one, baseJ, baseS, titleJ, titleS, ...play] = scaled([
    1,
    ...interval('staticScreen', trial.staticScreen),
    ...interval('settledTitle', trial.settledTitle),
    ...trial.minutes.map((row) =>
      numeric('joules', row?.joules, Number.EPSILON),
    ),
  ]);
  const net = (joules, seconds) => [
    60n * (joules * baseS - baseJ * seconds),
    seconds * baseS,
  ];
  const sum = play.reduce((a, b) => a + b);
  return {
    base: fraction([60n * baseJ, baseS]),
    title: net(titleJ, titleS),
    game: net(sum, 60n * BigInt(MINUTES) * one),
  };
}

function middleRate(trials, key) {
  return trials
    .map((trial) => trial.rates[key])
    .sort(([a, b], [c, d]) => Number(a * d - b * c))[1];
}

function share([a, b], [c, d], limit) {
  const part = 100n * a * d;
  const whole = b * c;
  return { percent: fraction([part, whole]), over: part > limit * whole };
}

const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
function median(rows, key) {
  return rows.map((row) => row[key]).sort((a, b) => a - b)[1];
}

function utilization(rows) {
  return {
    gpuPercent: total(rows, 'gpuPercent') / rows.length,
    cpuPercent: total(rows, 'cpuPercent') / rows.length,
    temperatureC: total(rows, 'temperatureC') / rows.length,
  };
}

function sustained(trials) {
  const window = (key) => {
    const rows = trials.map((trial) => trial[key]);
    return {
      gpuPercent: median(rows, 'gpuPercent'),
      cpuPercent: median(rows, 'cpuPercent'),
      temperatureC: median(rows, 'temperatureC'),
    };
  };
  const all = trials.flatMap((trial) => trial.minutes);
  return {
    first: window('first'),
    last: window('last'),
    throttledMinutes: all.filter((row) => row.throttled).length,
    peakC: Math.max(...all.map((row) => row.temperatureC)),
  };
}

function summarizeTrial(trial, hz) {
  const id = name('id', trial?.id);
  if (!Array.isArray(trial.minutes) || trial.minutes.length !== MINUTES)
    throw new Error(id + ' needs 20 complete minutes');
  const rates = ratesFor(trial);
  const minutes = trial.minutes.map((row) => minute(row, rates.base));
  if (rates.game[0] <= 0n)
    throw new Error(id + ' gameplay does not exceed the static baseline');
  numeric('hidden.seconds', trial.hidden?.seconds, Number.EPSILON);
  for (const key of HIDDEN) count('hidden.' + key, trial.hidden[key]);
  const throttle = minutes.findIndex((row) => row.throttled);
  const frames = total(minutes, 'frames');
  const missed = total(minutes, 'missed');
  const slots = 60 * hz;
  // A missing minute and a double-counted minute can have a perfect mean.
  const unmatchedMinutes = minutes.flatMap(({ frames, missed }, i) =>
    Math.abs(frames + missed - slots) < slots / 100 ? [] : [i + 1],
  );
  return {
    id,
    minutes,
    hidden: trial.hidden,
    first: utilization(minutes.slice(0, 5)),
    last: utilization(minutes.slice(-5)),
    firstThrottledMinute: throttle < 0 ? null : throttle + 1,
    rates,
    staticJoulesPerMinute: rates.base,
    titleJoulesPerMinute: fraction(rates.title),
    joulesPerMinute: fraction(rates.game),
    fps: frames / (60 * MINUTES),
    unmatchedMinutes,
    cadence:
      unmatchedMinutes.length === 0 &&
      missed * 100 < frames + missed &&
      frames > slots * MINUTES * 0.99,
  };
}

function byMinute(index, trials) {
  const rows = trials.map((trial) => trial.minutes[index]);
  const result = { minute: index + 1 };
  for (const key of [
    'joulesAboveStatic',
    'frames',
    'missed',
    'cpuPercent',
    'gpuPercent',
    'temperatureC',
  ])
    result[key] = median(rows, key);
  return {
    ...result,
    throttledTrials: rows.filter((row) => row.throttled).length,
  };
}

function summarizePower(input, hz = HZ) {
  if (!Array.isArray(input.trials) || input.trials.length !== 3)
    throw new Error('Provide three trials per build');
  const trials = input.trials.map((trial) => summarizeTrial(trial, hz));
  if (new Set(trials.map((row) => row.id)).size !== 3)
    throw new Error('Do not repeat a trial id');
  return {
    build: input.build.trim(),
    rates: {
      game: middleRate(trials, 'game'),
      title: middleRate(trials, 'title'),
    },
    trials: trials.map(({ rates: _rates, ...trial }) => trial),
    sustained: sustained(trials),
    belowStatic: trials
      .filter((row) => row.titleJoulesPerMinute < 0)
      .map((row) => row.id),
    joulesPerMinute: median(trials, 'joulesPerMinute'),
    titleJoulesPerMinute: median(trials, 'titleJoulesPerMinute'),
    byMinute: Array.from({ length: MINUTES }, (_, i) => byMinute(i, trials)),
  };
}

/** Keep gross meter draw when a panel switch changes the static baseline. */
export function readHandsetPower(input) {
  if (input?.version !== 'handset-1' || input.profiling !== false)
    throw new Error('Expected an unprofiled handset-1 diagnostic capture');
  const conditions = settings(input);
  numeric('hz', input.hz, 45, conditions.displayHz);
  const { rates: _rates, ...summary } = summarizePower(input, input.hz);
  for (const [i, trial] of summary.trials.entries())
    trial.grossJoulesPerMinute =
      total(input.trials[i].minutes, 'joules') / MINUTES;
  const grossJoulesPerMinute = median(summary.trials, 'grossJoulesPerMinute');
  return { conditions, grossJoulesPerMinute, ...summary };
}

function matchedConditions(original, current) {
  const conditions = controls(original);
  const match = controls(current);
  for (const key of CONDITIONS)
    if (conditions[key] !== match[key])
      throw new Error(
        'Unmatched ' + key + ': capture the same conditions for both builds',
      );
  return conditions;
}

/** Analyze measurements from the same physical setup. Keep individual failures alongside the medians. */
export function comparePower(original, current) {
  const conditions = matchedConditions(original, current);
  const { rates: previous, ...baseline } = summarizePower(original);
  const { rates: next, ...candidate } = summarizePower(current);
  if (baseline.build === candidate.build)
    throw new Error('Identify two distinct builds');
  const gameplay = share(next.game, previous.game, 80n);
  const title = share(next.title, next.game, 15n);
  const failures = [];
  if (gameplay.over) failures.push('reduction');
  if (title.over) failures.push('title');
  if (baseline.titleJoulesPerMinute < 0) failures.push('baseline.belowStatic');
  if (candidate.titleJoulesPerMinute < 0)
    failures.push('candidate.belowStatic');
  if (baseline.trials.some((t) => !t.cadence))
    failures.push('baseline.cadence');
  if (candidate.trials.some((t) => !t.cadence))
    failures.push('candidate.cadence');
  for (const key of HIDDEN)
    if (candidate.trials.some((t) => t.hidden[key] > 0))
      failures.push('hidden.' + key);
  return {
    conditions,
    baseline,
    candidate,
    reductionPercent: 100 - gameplay.percent,
    titlePercent: title.percent,
    failures,
  };
}

function heat(label, build) {
  const { first, last, throttledMinutes, peakC } = build.sustained;
  const compare = (key, unit) =>
    first[key].toFixed(1) + unit + ' → ' + last[key].toFixed(1) + unit;
  const noise = build.belowStatic.length
    ? ' · title below static in ' + build.belowStatic.join(', ')
    : '';
  return (
    label +
    ' first → last 5 min · GPU ' +
    compare('gpuPercent', '%') +
    ' · ' +
    compare('temperatureC', ' °C') +
    ' · hottest minute ' +
    peakC.toFixed(1) +
    ' °C · throttled ' +
    throttledMinutes +
    '/' +
    MINUTES * build.trials.length +
    ' min' +
    noise +
    '\n'
  );
}

function runPower(argv) {
  const { values } = parseArgs({
    args: argv.filter((arg) => arg !== '--'),
    options: {
      baseline: { type: 'string' },
      candidate: { type: 'string' },
      check: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    process.stdout.write(
      'pnpm bench:power --baseline original.json --candidate candidate.json [--check]\nCapture format in tooling/bench/fury/README.md\n',
    );
    return;
  }
  const load = (key) =>
    JSON.parse(readFileSync(name('--' + key, values[key]), 'utf8'));
  const a = load('baseline');
  const b = load('candidate');
  const result = comparePower(a, b);
  const dir = benchDirectory(result.conditions.target + '-power');
  writeBench(dir, 'baseline', a);
  writeBench(dir, 'candidate', b);
  writeBench(dir, 'summary', result);
  process.stdout.write(
    'Power ' +
      dir +
      '\n' +
      heat('Baseline', result.baseline) +
      heat('Candidate', result.candidate) +
      result.reductionPercent.toFixed(2) +
      '% energy reduction · ' +
      result.titlePercent.toFixed(2) +
      '% title share · ' +
      (result.failures.join(', ') || 'within energy limits') +
      '\n',
  );
  if (values.check && result.failures.length) process.exitCode = 1;
}

if (import.meta.main) runPower(process.argv.slice(2));
