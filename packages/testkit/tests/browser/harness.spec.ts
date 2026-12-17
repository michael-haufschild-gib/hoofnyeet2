import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { stateHash } from '../../../core/src/index.ts';
import { playSim } from '../../src/index.ts';
import { chaser, coinsTaken, walkSim } from '../support/walk-sim.ts';
import {
  callFixture,
  harnessState,
  openFixture,
  openHarness,
  watchPage,
} from './harness.ts';

test('the e2e harness mounts testkit/sample, whose walk sim played in the page ends on the state, summary and log Node plays', async ({
  page,
}) => {
  const trouble = watchPage(page);
  await openFixture(page, 'testkit/sample');
  const node = playSim(walkSim, {
    options: { seed: 11, width: 24 },
    bot: chaser,
    until: coinsTaken(12),
    maxTicks: 5000,
  });
  const inPage = await callFixture(page, 'play', 11, 12);
  expect(inPage).toEqual({
    hash: stateHash(node.state),
    summary: node.summary,
    log: node.log,
  });
  await expect(page.locator('#kiln-fixture output')).toHaveText(
    `coins 12 by tick ${node.log.end}`,
  );
  expect(trouble).toEqual({ console: [], errors: [], failed: [] });
});

test('stateHash in the page gives every plain-JSON hash vector of packages/core/tests/fixtures/hash-vectors.json the hash Node recorded', async ({
  page,
}) => {
  const vectors: {
    hashes: { name: string; value: unknown; mode: string; hash: string }[];
  } = JSON.parse(
    readFileSync('packages/core/tests/fixtures/hash-vectors.json', 'utf8'),
  );
  const plain = vectors.hashes.filter(
    (entry) =>
      entry.mode === 'throw' && !JSON.stringify(entry.value).includes('{"$":'),
  );
  await openFixture(page, 'testkit/sample');
  const hashes: unknown[] = [];
  for (const entry of plain)
    hashes.push(await callFixture(page, 'hash', JSON.stringify(entry.value)));
  expect(plain.length).toBe(7);
  expect(hashes).toEqual(plain.map((entry) => entry.hash));
});

test('the harness fails an unknown fixture, names the fixtures it can mount and raises a page error', async ({
  page,
}) => {
  const trouble = watchPage(page);
  await openHarness(page, 'testkit/missing');
  const harness = await harnessState(page);
  expect(harness.state).toBe('failed');
  expect(harness.fixtures).toContain('testkit/sample');
  const why = `no fixture "testkit/missing"; the harness knows ${harness.fixtures.join(', ')}`;
  expect(harness.error).toBe(why);
  // WebKit prefixes the message with the error's name.
  await expect
    .poll(() =>
      trouble.errors.map((message) => message.replace(/^Error: /, '')),
    )
    .toEqual([why]);
});
