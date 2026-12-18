#!/usr/bin/env node
/**
 * Plays the brawl headlessly with bots of differing skill. A death restarts
 * the level it happened on, as it does for a player, so the measure is how
 * many attempts each level costs. Run with node --import tsx:
 *
 *   games/fury/scripts/fury-balance.mjs [--seeds 12] [--skill <name>] [--levels 12]
 *   games/fury/scripts/fury-balance.mjs --json --seeds 200 [--out <file>]
 *
 * --json writes per skill and level the clear rate, first-try rate, attempts,
 * hurts per attempt and seconds to clear, each with a seeded bootstrap 95 %
 * CI over the seeds, to games/fury/tests/golden/fury/balance.json (the W0 baseline later
 * balance runs must stay inside).
 */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { choosePerk, createFury, stepFury, tapFury } from '../src/sim/sim.ts';
import { kickable } from '../src/sim/combat/kick.ts';
import { REACH, RULES, STEP, STRIKE } from '../src/sim/tuning.ts';
import { hashSeed, random } from '../../../packages/core/src/index.ts';
import { writeGenerated } from '../tests/support/golden.ts';

/**
 * sigma: timing error in seconds. aim: how far from the beat they aim, as a
 * share of the reach. wrong: wrong-side taps. vip: chance of kicking a VIP.
 * lapse: attackers ignored outright. mash: random taps per second. react:
 * seconds an attacker has to be on screen before the bot can answer it.
 */
const SKILLS = {
  masher: {
    sigma: 0.2,
    aim: 0.9,
    wrong: 0.12,
    vip: 0.9,
    lapse: 0.1,
    mash: 4,
    react: 0.4,
  },
  novice: {
    sigma: 0.09,
    aim: 0.7,
    wrong: 0.05,
    vip: 0.5,
    lapse: 0.05,
    react: 0.36,
  },
  casual: {
    sigma: 0.06,
    aim: 0.45,
    wrong: 0.025,
    vip: 0.2,
    lapse: 0.02,
    react: 0.3,
  },
  skilled: {
    sigma: 0.035,
    aim: 0.15,
    wrong: 0.008,
    vip: 0.03,
    lapse: 0.006,
    react: 0.24,
  },
  expert: {
    sigma: 0.018,
    aim: 0,
    wrong: 0.002,
    vip: 0,
    lapse: 0.001,
    react: 0.19,
  },
  perfect: { sigma: 0, aim: 0, wrong: 0, vip: 0, lapse: 0, react: 0 },
};

/** Attackers farther out than this are off a phone's screen. */
const IN_VIEW = 300;

/** Attempts at one level after which a bot is called stuck. */
const GIVE_UP = 30;

function gauss(roll) {
  return Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
}

function nearest(s, side) {
  let target;
  for (const e of s.enemies) {
    if (!kickable(s, e, side)) continue;
    if (!target || e.d < target.d) target = e;
  }
  return target;
}

/** Decides once per target how this bot will treat it. */
function planFor(bot, target, side) {
  const key = [target.uid, side, target.flips, target.hp].join(':');
  const known = bot.plans.get(key);
  if (known) return known;
  const { skill, roll } = bot;
  const ideal = STRIKE + (REACH - STRIKE) * skill.aim * roll();
  const plan = {
    d: ideal + gauss(roll) * skill.sigma * target.v,
    skip: roll() < skill.lapse,
    spare: target.kind === 'vip' && roll() >= skill.vip,
    wrong: roll() < skill.wrong,
  };
  bot.plans.set(key, plan);
  return plan;
}

/** Notes when each attacker first comes into view. */
function look(bot, s) {
  for (const e of s.enemies) {
    if (e.d <= IN_VIEW && !bot.seen.has(e.uid)) bot.seen.set(e.uid, s.time);
  }
}

/** True once the bot has had its reaction time to look at an attacker. */
function noticed(bot, s, target) {
  const since = bot.seen.get(target.uid);
  return since !== undefined && s.time - since >= bot.skill.react;
}

function ready(s, target, plan, skill) {
  if (target.path.type !== 'arc') return target.d <= plan.d;
  const progress = (s.time - target.path.at) / target.path.span;
  return progress >= 0.9 - skill.aim * 0.1;
}

function mash(bot, s, side) {
  const rate = bot.skill.mash ?? 0;
  if (bot.roll() >= rate * STEP) return;
  tapFury(s, side);
  bot.lastTap[side] = s.time;
}

function playSide(bot, s, side) {
  if (s.time - bot.lastTap[side] < 0.09) return;
  const target = nearest(s, side);
  if (!target) {
    mash(bot, s, side);
    return;
  }
  const plan = planFor(bot, target, side);
  if (plan.skip || plan.spare || !ready(s, target, plan, bot.skill)) return;
  if (!noticed(bot, s, target)) return;
  tapFury(s, plan.wrong ? -side : side);
  plan.wrong = false;
  bot.lastTap[side] = s.time;
}

const COUNTED = { trick: 'tricks', super: 'supers', hurt: 'hurts' };

/** Tallies the events of one step and clears them. */
function watch(s, seen) {
  for (const ev of s.events) {
    const key = COUNTED[ev.type];
    if (key) seen[key] += 1;
    if (ev.type === 'rank') seen.rank = ev.grade;
    if (ev.type === 'phase' && ev.phase === 'clear') seen.clearAt = s.time;
  }
  s.events.length = 0;
  if (s.time < s.meter.until) seen.raging += STEP;
}

/** One attempt at the level `resume` points at. */
function playLevel(seed, skill, resume, attempt) {
  const s = createFury({ seed, resume });
  const level = s.stop;
  const roll = random((seed ^ 0x9e3779b9) + level * 131 + attempt * 7919);
  const bot = {
    skill,
    roll,
    plans: new Map(),
    seen: new Map(),
    lastTap: { '-1': -1, 1: -1 },
  };
  const seen = {
    tricks: 0,
    raging: 0,
    supers: 0,
    hurts: 0,
    rank: '-',
    clearAt: null,
  };
  while (s.phase !== 'dead' && s.stop === level && s.time < 400) {
    stepFury(s);
    watch(s, seen);
    if (s.phase === 'pick') choosePerk(s, Math.floor(roll() * s.offer.length));
    look(bot, s);
    playSide(bot, s, -1);
    playSide(bot, s, 1);
  }
  return { s, cleared: s.stop > level, ...seen };
}

/** A whole run: every level until `levels` are cleared or one cannot be. */
export function playCampaign(seed, skill, levels = 12) {
  const out = {
    attempts: [],
    hurts: [],
    ranks: [],
    seconds: [],
    time: 0,
    tricks: 0,
    raging: 0,
    supers: 0,
  };
  let resume = null;
  let state = null;
  for (let level = 0; level < levels; level += 1) {
    let tries = 0;
    let cleared = false;
    let hurts = 0;
    let rank = '-';
    let seconds = null;
    while (!cleared && tries < GIVE_UP) {
      tries += 1;
      const run = playLevel(seed, skill, resume, tries);
      hurts += run.hurts;
      rank = run.rank;
      seconds = run.clearAt;
      cleared = run.cleared;
      state = run.s;
      resume = run.s.checkpoint;
      out.time += run.s.time;
      out.tricks += run.tricks;
      out.raging += run.raging;
      out.supers += run.supers;
    }
    out.attempts.push(cleared ? tries : Infinity);
    out.hurts.push(hurts / tries);
    out.ranks.push(rank);
    out.seconds.push(seconds);
    if (!cleared) break;
  }
  const tally = state?.tally;
  const perfect = tally ? (100 * tally.perfects) / Math.max(1, tally.hits) : 0;
  return { ...out, perfect, score: tally?.score ?? 0 };
}

function median(list) {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** Median hits taken per attempt at each level. */
function hurtRow(results, levels) {
  const cells = [];
  for (let level = 0; level < levels; level += 1) {
    const taken = results
      .map((r) => r.hurts[level])
      .filter((value) => value !== undefined);
    cells.push((taken.length > 0 ? median(taken).toFixed(0) : '-').padStart(3));
  }
  return '   hits ' + cells.join('') + '\n';
}

/** The commonest rank each level earned. */
function rankRow(results, levels) {
  const cells = [];
  for (let level = 0; level < levels; level += 1) {
    const got = results.map((r) => r.ranks[level] ?? '-').sort();
    cells.push((got[Math.floor(got.length / 2)] ?? '-').padStart(3));
  }
  return '   rank ' + cells.join('') + '\n';
}

function report(name, results, levels) {
  const tries = [];
  for (let level = 0; level < levels; level += 1) {
    const at = median(results.map((r) => r.attempts[level] ?? Infinity));
    tries.push((Number.isFinite(at) ? String(at) : 'x').padStart(3));
  }
  const cleared = results.map((r) => r.attempts.filter(Number.isFinite).length);
  const share = median(results.map((r) => (100 * r.raging) / r.time));
  const cells = [
    name.padEnd(8),
    tries.join(''),
    String(median(cleared)).padStart(5),
    (median(results.map((r) => r.time)) / 60).toFixed(1).padStart(7),
    share.toFixed(0).padStart(6),
    String(median(results.map((r) => r.tricks))).padStart(7),
    String(median(results.map((r) => r.supers))).padStart(7),
    median(results.map((r) => r.perfect))
      .toFixed(0)
      .padStart(6),
    String(median(results.map((r) => r.score))).padStart(10),
  ];
  process.stdout.write(
    cells.join(' ') +
      '\n' +
      hurtRow(results, levels) +
      rankRow(results, levels),
  );
}

const RESAMPLES = 1000;

const round = (x) => Math.round(x * 1e4) / 1e4;

/** Mean of one metric over the seeds, with a percentile bootstrap 95 % CI. */
function estimate(values, label) {
  const n = values.length;
  if (n === 0) return null;
  const roll = random(hashSeed('fury-balance:' + label));
  const means = [];
  for (let b = 0; b < RESAMPLES; b += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += values[Math.floor(roll() * n)];
    means.push(sum / n);
  }
  means.sort((a, b) => a - b);
  const mean = round(values.reduce((a, b) => a + b, 0) / n);
  const lo = round(means[Math.floor(RESAMPLES * 0.025)]);
  return { n, mean, lo, hi: round(means[Math.ceil(RESAMPLES * 0.975) - 1]) };
}

/** One level's row: rates over every seed, the rest over the seeds that got there. */
function levelRow(results, level, label) {
  const tries = (r) => r.attempts[level];
  const reached = results.filter((r) => r.attempts.length > level);
  const cleared = reached.filter((r) => Number.isFinite(tries(r)));
  const metric = (name, list, pick) =>
    estimate(list.map(pick), `${label}:${level}:${name}`);
  return {
    level: level + 1,
    reached: reached.length,
    clear: metric('clear', results, (r) => (Number.isFinite(tries(r)) ? 1 : 0)),
    firstTry: metric('firstTry', reached, (r) => (tries(r) === 1 ? 1 : 0)),
    attempts: metric('attempts', cleared, tries),
    hurts: metric('hurts', reached, (r) => r.hurts[level]),
    seconds: metric('seconds', cleared, (r) => r.seconds[level]),
  };
}

/** Campaigns on seeds 1000, 1007, 1014, … */
function campaigns(seeds, skill, levels) {
  const seed = (i) => 1000 + i * 7;
  return Array.from({ length: seeds }, (_, i) =>
    playCampaign(seed(i), skill, levels),
  );
}

async function writeJson({ seeds, levels, skills, out }) {
  const report = {
    about:
      'scripts/fury-balance.mjs --json: per skill and level, mean and bootstrap 95 % CI',
    rules: RULES,
    seeds: { count: seeds, first: 1000, step: 7 },
    levels,
    giveUp: GIVE_UP,
    bootstrap: { resamples: RESAMPLES, confidence: 0.95 },
    skills: {},
  };
  for (const [name, skill] of skills) {
    const results = campaigns(seeds, skill, levels);
    const rows = Array.from({ length: levels }, (_, i) =>
      levelRow(results, i, name),
    );
    report.skills[name] = rows;
    const clear = rows.map((row) => row.clear?.mean.toFixed(2)).join(' ');
    process.stdout.write(`${name.padEnd(8)} clear rate per level ${clear}\n`);
  }
  await writeGenerated(resolve(out), report);
}

function writeText({ seeds, levels, skills }) {
  const head = Array.from({ length: levels }, (_, i) =>
    String(i + 1).padStart(3),
  ).join('');
  process.stdout.write(
    'skill    attempts per level' +
      head.slice(18) +
      ' done  minutes rage%  tricks  supers  perf%      score\n' +
      '        ' +
      head +
      '\n',
  );
  for (const [name, skill] of skills)
    report(name, campaigns(seeds, skill, levels), levels);
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const { values } = parseArgs({
    options: {
      seeds: { type: 'string', default: '12' },
      skill: { type: 'string' },
      levels: { type: 'string', default: '12' },
      json: { type: 'boolean', default: false },
      out: {
        type: 'string',
        default: resolve(
          import.meta.dirname,
          '../tests/golden/fury/balance.json',
        ),
      },
    },
  });
  const { skill, out, json } = values;
  const skills = Object.entries(SKILLS).filter(
    ([name]) => !skill || skill === name,
  );
  const run = {
    seeds: Number(values.seeds),
    levels: Number(values.levels),
    skills,
    out,
  };
  await (json ? writeJson(run) : writeText(run));
}
