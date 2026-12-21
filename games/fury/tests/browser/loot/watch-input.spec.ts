import { test, type Page } from '@playwright/test';
import type { InputLog, Json } from '../../../../../packages/core/src/index';
import { STEP } from '../../../src/sim/tuning';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
} from '../fury-fixtures';
import { stampHeldInputs } from '../fury-probes';

const end = Math.round(10 / STEP);

async function enter(page: Page, watch: boolean) {
  await page.goto('/');
  const label = watch ? 'I wanna watch' : 'Free Play';
  await page.getByRole('button', { name: label, exact: true }).click();
  const gate = page.getByRole('dialog', { name: label, exact: true });
  await gate.getByRole('spinbutton').fill('200');
  await gate
    .getByRole('button', {
      name: watch ? 'Watch level 200' : 'Play level 200',
      exact: true,
    })
    .click();
  if (!watch)
    await page
      .getByRole('dialog', { name: 'Controls' })
      .getByRole('button', { name: 'Play', exact: true })
      .click();
  await runPlaying(page);
}

function keyFor(tap: Json) {
  const edge = tap && typeof tap === 'object' && 'key' in tap ? tap.key : tap;
  if (edge === 'P') return 's';
  if (edge === 'R') return 'ArrowRight';
  if (edge === 'L') return 'a';
  if (edge === 'sDown' || edge === 'sUp' || edge === 'S') return 'ArrowUp';
  throw Error('The audience saw a command unavailable on the keyboard.');
}

function recording(page: Page) {
  return page.evaluate(() => {
    if (!window.__kiln) throw Error('Missing run');
    return window.__kiln.log().inputs;
  });
}

// Each of two fingers on each hand gets one ordinary binding. Only SPECIAL
// releases are in a run log. Let the other fingers lift after 50 ms.
function fingers(tape: InputLog['inputs']) {
  const edges: { tick: number; key: string; up: boolean }[] = [];
  const flight = Math.ceil(0.05 / STEP);
  for (const [tick, action] of tape) {
    // The input mapper emits this edge when a fresh press follows a long pause.
    if (action === 'cancel') continue;
    const key = keyFor(action);
    edges.push({ tick, key, up: action === 'sUp' });
    if (key !== 'ArrowUp' && tick + flight <= end)
      edges.push({ tick: tick + flight, key, up: true });
  }
  return edges.sort((a, b) => a.tick - b.tick);
}

test('the same four physical keys in level 200 Free Play reproduce the watched inputs and the full combat state', async ({
  page,
  context,
}) => {
  await prepare(context, {
    boot: { hold: true, seed: 11 },
    save: { tutorialDone: true },
  });
  await enter(page, true);
  const opening = await furyState(page);
  await seekTick(page, end);
  const tape = await recording(page);
  const watched = await furyState(page);
  expect(tape.some(([, action]) => action === 'P')).toBe(true);
  expect(tape.some(([, action]) => action === 'sUp')).toBe(true);
  expect(tape.some(([, action]) => action === 'cancel')).toBe(true);
  expect(watched.tally.kills).toBeGreaterThan(opening.tally.kills);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await enter(page, false);
  expect(await furyState(page)).toEqual(opening);
  await stampHeldInputs(page);
  for (const { tick, key, up } of fingers(tape)) {
    await seekTick(page, tick - 1);
    if (up) await page.keyboard.up(key);
    else await page.keyboard.down(key);
  }
  await seekTick(page, end);
  expect(await recording(page)).toEqual(tape);
  expect(await furyState(page)).toEqual(watched);
});
