import { expect, test } from '@playwright/test';
import { stateHash } from '../../../core/src/index.ts';
import { metronomeBot, metronomeSim, playSim } from '../../src/index.ts';
import { callFixture, openFixture, watchPage } from './harness.ts';

test('the metronome played by its bot in the page ends level 2 of seed 7 on the hash and summary Node reaches', async ({
  page,
}) => {
  const trouble = watchPage(page);
  await openFixture(page, 'testkit/metronome');
  const node = playSim(metronomeSim, {
    options: { seed: 7, level: 2 },
    bot: metronomeBot,
    until: (s) => s.endedAt !== null,
    maxTicks: 1000,
  });
  expect(await callFixture(page, 'play', 7, 2)).toEqual({
    hash: stateHash(node.state),
    summary: { hits: 8, misses: 0, strays: 0, end: 480, beats: 8 },
  });
  expect(trouble).toEqual({ console: [], errors: [], failed: [] });
});
