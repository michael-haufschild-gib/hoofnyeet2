import { readFileSync } from 'node:fs';
import { hashSeed } from '../../../packages/core/src/index.ts';
import {
  doubleThumbBot,
  footworkBot,
  perfectBot,
  quitterBot,
  rerollBot,
  sloppyBot,
  whiffBot,
} from '../tests/support/fury-bot.ts';

/** Resumed goldens start here: guest bosses, the sun, laps 2 and 3, the eve of overtime, overtime, its second lap. */
export const FURY_STOPS = [8, 11, 12, 24, 35, 36, 48];

/** The controlled input policy behind each recipe. */
export const FURY_BOTS = {
  doubleThumb: () => doubleThumbBot,
  perfect: () => perfectBot,
  handsOffBonus: () => (state, act) => {
    if (!state.demolition) perfectBot(state, act);
  },
  special: () => footworkBot('mercenary'),
  boot: () => footworkBot('boot'),
  reroll: () => rerollBot,
  sloppy: (bot) => sloppyBot(bot.seed),
  whiff: (bot) => whiffBot(bot.seed),
  quitter: (bot) => quitterBot(bot.tick),
};

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Goldens in recording order; `until` is the stop that ends one, null = death. */
export function furyRecipes(checkpointsFile) {
  const { checkpoints } = readJson(checkpointsFile);
  const resume = (stop) => {
    const from = checkpoints.find((c) => c.stop === stop);
    if (!from) throw new Error('no checkpoint at stop ' + stop);
    return { seed: from.seed, resume: from };
  };
  const perfect = (name, options, until) => ({
    name,
    bot: { name: 'perfect', until },
    options,
  });
  const again = (earlier) => ({
    seed: earlier.state.seed,
    resume: earlier.state.checkpoint,
  });
  return [
    {
      name: 'double-thumb-stop11',
      bot: { name: 'doubleThumb', until: 12 },
      options: resume(11),
    },
    {
      name: 'special-777',
      bot: { name: 'special', until: 3 },
      options: { seed: 777 },
    },
    {
      name: 'boot-stop48',
      bot: { name: 'boot', until: 49 },
      options: resume(48),
    },
    perfect('perfect-11-l4', { seed: 11 }, 4),
    ...[11, 2024, 90210].map((seed) =>
      perfect(`perfect-${seed}-l8`, { seed }, 8),
    ),
    {
      name: 'sloppy-2024',
      bot: { name: 'sloppy', seed: 7, until: 3 },
      options: { seed: 2024 },
    },
    {
      name: 'whiff-stop35',
      bot: { name: 'whiff', seed: 3, until: 36 },
      options: resume(35),
    },
    {
      name: 'reroll-90210',
      bot: { name: 'reroll', until: 3 },
      options: { seed: 90210 },
    },
    {
      name: 'death-stop08',
      bot: { name: 'quitter', tick: 1200, until: null },
      options: resume(8),
    },
    {
      name: 'again-stop08',
      bot: { name: 'perfect', until: 9, after: 'death-stop08' },
      options: (done) => again(done.get('death-stop08')),
    },
    perfect('daily-2026-12-16', { seed: hashSeed('fury-daily:2026-12-16') }, 2),
    perfect('tutorial-11', { seed: 11, tutorial: true }, 1),
    perfect('demolition-stop12', resume(12), 16),
    {
      name: 'timeout-stop12',
      bot: { name: 'handsOffBonus', until: 16 },
      options: resume(12),
    },
    perfect('siege-stop36', resume(36), 40),
    ...FURY_STOPS.map((stop) =>
      perfect(
        `resume-stop${String(stop).padStart(2, '0')}`,
        resume(stop),
        stop + 1,
      ),
    ),
  ];
}
