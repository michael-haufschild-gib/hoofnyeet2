import { parseArgs } from 'node:util';
import { BLIND_HANDS } from './hands.mjs';
import { blindEntries, blindTrials } from './blind.mjs';
import { RULES } from '../../src/sim/tuning.ts';
import { MOBILE_HZ } from './people.mjs';

function natural(value, limit) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > limit)
    throw new Error('Expected an integer from 1 to ' + limit);
  return n;
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value =
    (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
  return Math.round(value * 100) / 100;
}

function measures(rows) {
  const starts = rows.map((row) => row.trials[0]);
  const wins = starts.filter((x) => x.cleared);
  return {
    starts: starts.length,
    first: wins.length,
    eventually: rows.filter((row) => row.trials.at(-1).cleared).length,
    unfinished: rows.filter((row) => row.trials.at(-1).timeout).length,
    boss: starts.filter((x) => x.bossTicks > 0).length,
    downsPerSecond: median(
      starts.map((x) => (x.downs * MOBILE_HZ) / x.combatTicks),
    ),
    losingCombatSeconds: median(
      starts.filter((x) => !x.cleared).map((x) => x.combatTicks / MOBILE_HZ),
    ),
    winningCombatSeconds: median(wins.map((x) => x.combatTicks / MOBILE_HZ)),
    winningBossSeconds: median(wins.map((x) => x.bossTicks / MOBILE_HZ)),
    winningDowns: median(wins.map((x) => x.downs)),
    winningDistinct: median(wins.map((x) => x.distinct)),
    winningPaid: median(wins.map((x) => x.paid)),
    winningHurts: median(wins.map((x) => x.hurts)),
    winningAuto: median(wins.map((x) => x.auto)),
    winningSpecials: median(wins.map((x) => x.gold)),
  };
}

const stringOption = (value) => ({ type: 'string', default: value });
const { values } = parseArgs({
  options: {
    levels: stringOption('129,200'),
    profiles: stringOption('mash,two,thumbs,keys'),
    attempts: stringOption('1'),
    people: stringOption('8'),
    courses: stringOption('18'),
    sample: stringOption('tour'),
    moves: { type: 'string' },
  },
});
const sample = values.sample;
const attempts = natural(values.attempts, 100);
const people = natural(values.people, 10000);
const courses = natural(values.courses, 10000);
for (const number of values.levels.split(',')) {
  const level = natural(number, 200);
  const entries = blindEntries(level, courses, sample);
  for (const name of values.profiles.split(',')) {
    if (!Object.hasOwn(BLIND_HANDS, name))
      throw new Error('Unknown profile ' + name);
    const template = BLIND_HANDS[name];
    const style =
      values.moves === undefined
        ? template
        : {
            ...template,
            moves: values.moves.split(',').map((id) => natural(id, 50)),
          };
    const rows = blindTrials(entries, style, people, attempts, sample);
    console.log(
      JSON.stringify({
        rules: RULES,
        level,
        name,
        sample,
        style,
        people,
        courses,
        attempts,
        ...measures(rows),
      }),
    );
  }
}
