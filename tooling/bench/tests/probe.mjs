import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(
  new URL('../fury/collector.mjs', import.meta.url),
  'utf8',
);

/** Real browser collector with a deterministic clock and a single level in memory. */
export function collector(config = {}) {
  const context = {
    __profilePlan: { frames: 100, options: { seed: 5 }, ...config },
    performance: {
      timeOrigin: 0,
      now: () => 10,
      setResourceTimingBufferSize() {},
      getEntriesByType: () => [],
    },
    document: { querySelector: () => null, visibilityState: 'visible' },
    requestAnimationFrame: (callback) => callback(),
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 2,
    structuredClone,
  };
  runInNewContext(script, context);
  const probe = context.__furyBench;
  const state = {
    phase: 'intro',
    seed: 11,
    stop: 0,
    perks: [],
    tally: { score: 0 },
    route: ['farm'],
    checkpoint: { tally: { score: 19 } },
  };
  probe.level(state);
  state.route[0] = 'moon';
  state.checkpoint.tally.score++;
  return probe;
}
