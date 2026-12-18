import { expect, type Page, test } from '@playwright/test';

/** Calls `name` on the react/game fixture's handle (the e2e harness's call) with JSON `args`. */
const fixture = (
  page: Page,
  name: string,
  ...args: unknown[]
): Promise<unknown> =>
  page.evaluate(
    ([method, given]) =>
      Reflect.get(window, '__kilnHarness').call(method, given),
    [name, args] as const,
  );

/** Console errors, page errors and failed requests from now on. */
function trouble(page: Page): string[] {
  const seen: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') seen.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => seen.push(`page: ${error.message}`));
  page.on('requestfailed', (request) => seen.push(`failed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400)
      seen.push(`${response.status()}: ${response.url()}`);
  });
  return seen;
}

/** What devices() reads while the page's one host serves it: the canvas, audio context and box mark() saw. */
const KEPT = {
  made: 1,
  canvases: 1,
  inViewport: 'kiln-stage',
  sameCanvas: true,
  sameAudio: true,
  box: 'the marked box',
  audio: 'running',
};

/** The box mark() saw left the page empty: the host's container went with the canvas. */
const LEFT_EMPTY = 'the marked one is gone and holds 0';

/** Clicks the button named exactly `name`. */
function press(page: Page, name: string): Promise<void> {
  return page.getByRole('button', { name, exact: true }).click();
}

/** Opens the react/game fixture, waits for useHost's host and presses Play. */
async function play(page: Page): Promise<void> {
  await page.goto('/tooling/e2e/harness.html?fixture=react%2Fgame');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
  await expect(page.getByTestId('host')).toHaveText('ready');
  await expect(page.getByTestId('status')).toHaveText('no run');
  await press(page, 'Play');
  await expect(page.getByTestId('status')).toHaveText('running');
  await expect(page.getByTestId('screen')).toHaveText('play');
}

/** Resolves once the run steps past the tick it is on now. */
async function ticking(page: Page): Promise<void> {
  const from = Number(await fixture(page, 'tick'));
  await expect
    .poll(async () => Number(await fixture(page, 'tick')))
    .toBeGreaterThan(from);
}

test('a remount of the subtree holding useHost and GameViewport (what StrictMode and Fast Refresh do) and a screen without the viewport keep the one host: create runs once, the same canvas moves into the new box, the old box is left empty, and the run keeps ticking and taking taps', async ({
  page,
}) => {
  const problems = trouble(page);
  await play(page);
  await press(page, 'L');
  await expect
    .poll(() => fixture(page, 'devices'))
    .toEqual({ ...KEPT, sameCanvas: false, sameAudio: false, box: 'unmarked' });

  await fixture(page, 'mark');
  await press(page, 'Remount');
  await expect
    .poll(() => fixture(page, 'devices'))
    .toEqual({ ...KEPT, box: `a new box; ${LEFT_EMPTY}` });
  await expect(page.getByTestId('status')).toHaveText('running');
  await ticking(page);
  await press(page, 'R');
  await expect.poll(() => fixture(page, 'taps')).toEqual(['L', 'R']);

  await fixture(page, 'mark');
  await press(page, 'Menu');
  await expect(page.getByTestId('menu')).toHaveText('menu');
  await expect
    .poll(() => fixture(page, 'devices'))
    .toEqual({
      ...KEPT,
      canvases: 0,
      inViewport: null,
      sameCanvas: false,
      box: `no box; ${LEFT_EMPTY}`,
    });
  await ticking(page);
  await press(page, 'Game');
  await expect
    .poll(() => fixture(page, 'devices'))
    .toEqual({ ...KEPT, box: `a new box; ${LEFT_EMPTY}` });
  await ticking(page);
  expect(problems).toEqual([]);
});

test('the metronome boots through useHost, takes taps from useCommand, pauses while the page hides, resumes from a click, and Again keeps the renderer and the audio context', async ({
  page,
}) => {
  const problems = trouble(page);
  const status = page.getByTestId('status');
  const screen = page.getByTestId('screen');
  const ui = page.getByTestId('ui');
  await play(page);
  await press(page, 'L');
  await press(page, 'R');
  await expect.poll(() => fixture(page, 'taps')).toEqual(['L', 'R']);

  await fixture(page, 'hide');
  await expect(status).toHaveText('paused: hidden');
  const held = await fixture(page, 'tick');
  await fixture(page, 'frames', 10);
  expect(await fixture(page, 'tick')).toBe(held);
  await fixture(page, 'show');
  await fixture(page, 'frames', 2);
  await expect(status).toHaveText('paused: hidden');
  await expect
    .poll(async () => Object(await fixture(page, 'devices')).audio)
    .toBe('suspended');

  await press(page, 'Resume');
  await expect(status).toHaveText('running');
  await expect
    .poll(async () => Object(await fixture(page, 'devices')).audio)
    .toBe('running');
  await expect(screen).toHaveText('result');
  await expect(status).toHaveText('ended');
  await expect(ui).toHaveText(/^\d hits, \d misses, 0 left$/);
  const [hits, misses] =
    (await ui.innerText()).match(/\d+/g)?.map(Number) ?? [];
  expect((hits ?? 0) + (misses ?? 0)).toBe(8);

  await fixture(page, 'mark');
  await press(page, 'Again');
  await expect(screen).toHaveText('play');
  await expect(status).toHaveText('running');
  await expect(ui).toHaveText(/^0 hits, [0-8] misses, [0-8] left$/);
  await expect.poll(() => fixture(page, 'devices')).toEqual(KEPT);
  expect(problems).toEqual([]);
});
