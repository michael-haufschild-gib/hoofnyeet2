import { expect, type Page, test } from '@playwright/test';
import { callFixture } from './harness.ts';

/** The host/again fixture's `name`, called with no arguments. */
function again(page: Page, name: string): Promise<unknown> {
  return callFixture(page, name);
}

test('on the real page a host made in a container out of the page (as @kiln/react makes it) sizes its canvas once the container joins the page, and the metronome takes key taps, pauses on a pagehide and stays paused on the pageshow, resumes audio from a click, and Again keeps the canvas and the audio context', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto('/tooling/e2e/harness.html?fixture=host%2Fagain');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
  await expect.poll(() => again(page, 'status')).toEqual({ kind: 'running' });
  expect(await again(page, 'screen')).toBe('play');
  expect(await again(page, 'booted')).toBe('1px × 1px');
  await expect.poll(() => again(page, 'drawn')).toBe('640px × 360px');

  await page.keyboard.press('KeyF');
  await page.keyboard.press('KeyJ');
  await expect.poll(() => again(page, 'taps')).toEqual(['L', 'R']);
  await expect.poll(() => again(page, 'audio')).toBe('running');

  await again(page, 'leave');
  expect(await again(page, 'status')).toEqual({
    kind: 'paused',
    reasons: ['hidden'],
  });
  expect(await again(page, 'audio')).toBe('suspended');
  const held = await again(page, 'tick');
  await again(page, 'back');
  expect(await again(page, 'status')).toEqual({
    kind: 'paused',
    reasons: ['hidden'],
  });
  expect(await again(page, 'tick')).toBe(held);

  await page.getByRole('button', { name: 'Resume' }).click();
  expect(await again(page, 'status')).toEqual({ kind: 'running' });
  await expect.poll(() => again(page, 'audio')).toBe('running');
  await expect.poll(() => again(page, 'screen')).toBe('result');
  expect(await again(page, 'status')).toEqual({ kind: 'ended' });

  await page.getByRole('button', { name: 'Again' }).click();
  await expect.poll(() => again(page, 'status')).toEqual({ kind: 'running' });
  expect(await again(page, 'screen')).toBe('play');
  expect(await again(page, 'devices')).toEqual({
    canvases: 1,
    sameCanvas: true,
    sameAudio: true,
    gpu: 'ready',
  });
  expect(await again(page, 'audio')).toBe('running');
  expect(errors).toEqual([]);
});
