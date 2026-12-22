import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

const timeout = 45000;
const button = (frame, name) =>
  frame.getByRole('button', { name, exact: true });

async function switches(frame) {
  await frame.evaluate(() => window.probe.audio(true));
  await button(frame, 'Free Play').click();
  await button(frame, 'Back').click();
  await expect(button(frame, 'Sound on')).toBeVisible();
  await button(frame, 'Sound on').click();
  await expect(button(frame, 'Sound off')).toBeVisible();
  await frame.waitForFunction(() => {
    const state = window.probe.saved;
    if (!state) return false;
    const profile = JSON.parse(state).records.find(
      (item) => item.key === 'hoof-and-yeet:fury',
    );
    return profile?.text && JSON.parse(profile.text).data.effects === false;
  });
  await frame.evaluate(() => window.probe.audio(false));
  await expect(button(frame, 'Sound off')).toBeVisible();
  await expect(button(frame, 'Music unavailable')).toBeVisible();
  await frame.evaluate(() => window.probe.audio(true));
}

async function interruptMenu(page, frame) {
  await button(frame, 'Free Play').click();
  const gate = frame.getByRole('dialog', { name: 'Free Play', exact: true });
  const input = gate.getByRole('spinbutton');
  await input.fill('129');
  await frame.evaluate(() => window.probe.pause());
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await frame.evaluate(() => window.probe.resume());
  await expect(input).toHaveValue('129');
  await input.click();
  await page.keyboard.press('Escape');
  await expect(gate).toHaveCount(0);
  assert.equal(await frame.evaluate(() => window.probe.escape), false);
}

async function enterArena(frame) {
  const controls = frame.getByRole('dialog', { name: 'Controls' });
  const ready = button(frame, 'Pause');
  await controls.or(ready).first().waitFor();
  if (await controls.isVisible()) await button(frame, 'Play').click();
  await expect(ready).toBeVisible({ timeout });
}

async function firstSwing(frame, page) {
  await frame.evaluate(() => window.probe.audio(true));
  await button(frame, 'Free Play').click();
  await button(frame, 'Play level 1').click();
  await enterArena(frame);
  await page.keyboard.press('KeyA');
  await frame.waitForFunction(() => window.probe.timing.kick !== undefined);
  const t = await frame.evaluate(() => window.probe.timing);
  assert.ok(
    t.frame > 0 &&
      t.frame <= t.ready &&
      t.ready <= t.arena &&
      t.arena <= t.press &&
      t.press <= t.kick,
    JSON.stringify(t),
  );
  assert.ok(['plush-swing', 'kick'].includes(t.sound));
  return t;
}

async function fight(frame, page) {
  await button(frame, 'Free Play').click();
  await frame
    .getByRole('spinbutton', { name: 'Level', exact: true })
    .fill('37');
  await button(frame, 'Play level 37').click();
  await enterArena(frame);
  await page.keyboard.press('Escape');
  const quit = button(frame, 'Flee to the title');
  await expect(quit).toBeVisible();
  assert.equal(await frame.evaluate(() => window.probe.escape), false);
  await frame.evaluate(() => window.probe.pause());
  await expect(frame.locator('body')).toHaveAttribute('inert', '');
  await frame.evaluate(() => window.probe.resume());
  await quit.click();
  await expect(button(frame, 'Start kicking')).toBeVisible({ timeout });
}

const sizes = [
  [324, 1152],
  [324, 756],
  [324, 576],
  [390, 520],
  [412, 412],
  [520, 390],
  [576, 324],
  [756, 324],
  [1152, 324],
];

async function rotate(page, frame, action, subject) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await frame.waitForFunction(
      ([w, h]) => innerWidth === w && innerHeight === h,
      [width, height],
    );
    await expect(action).toBeInViewport({ ratio: 1 });
    await expect
      .poll(
        () =>
          action.evaluate((el) => {
            const rect = el.getBoundingClientRect();
            return (
              rect.width >= 44 &&
              rect.height >= 44 &&
              el.contains(
                document.elementFromPoint(
                  rect.left + rect.width / 2,
                  rect.top + rect.height / 2,
                ),
              )
            );
          }),
        { message: 'Touch target at ' + width + '×' + height },
      )
      .toBe(true);
    if (subject === 'picker')
      await expect(frame.getByRole('spinbutton')).toHaveValue('37');
    else {
      assert.ok(await subject.evaluate((canvas) => canvas.isConnected));
      const last = await frame.evaluate(() => window.probe.draws);
      await frame.waitForFunction((n) => window.probe.draws > n, last);
    }
  }
}

async function watchTouch(frame, page) {
  await button(frame, 'I wanna watch').tap();
  await frame.getByRole('spinbutton').fill('37');
  const watch = button(frame, 'Watch level 37');
  await rotate(page, frame, watch, 'picker');
  await page.setViewportSize({ width: 390, height: 844 });
  await watch.tap();
  const stop = button(frame, 'Stop');
  await expect(stop).toBeVisible({ timeout });
  await frame.waitForFunction(() => window.probe.download.open === 1);
  await frame.evaluate(() => window.probe.pause());
  await frame.waitForFunction(() => window.probe.download.interrupted === 1);
  assert.equal(await frame.evaluate(() => window.probe.download.open), 1);
  await frame.evaluate(() => window.probe.resume());
  await frame.waitForFunction(() => window.probe.download.open === 2);
  await expect(frame.locator('.fury-canvas canvas')).toBeVisible({ timeout });
  await expect(frame.locator('.fury-loading')).toHaveCount(0, { timeout });
  const count = await frame.evaluate(() => window.probe.draws);
  await frame.waitForFunction((n) => window.probe.draws > n, count);
  const canvas = await frame.locator('.fury-canvas canvas').elementHandle();
  assert.ok(canvas);
  const pos = await stop.boundingBox();
  assert.ok(pos);
  const held = await frame.evaluate(() => {
    window.probe.pause();
    return window.probe.draws;
  });
  await page.touchscreen.tap(pos.x + pos.width / 2, pos.y + pos.height / 2);
  await page.setViewportSize({ width: 568, height: 320 });
  await page.keyboard.press('Escape');
  const observed = await frame.evaluate(async () => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
    );
    return window.probe.draws;
  });
  assert.equal(observed, held, 'Rendering continued while the host was paused');
  await frame.evaluate(() => window.probe.resume());
  await button(frame, 'Keep watching').tap();
  await frame.waitForFunction((n) => window.probe.draws > n, held);
  await rotate(page, frame, stop, canvas);
  await stop.tap();
  await expect(button(frame, 'Start kicking')).toBeVisible({ timeout });
}

async function campaign(frame) {
  await button(frame, 'Start kicking').click();
  await button(frame, 'Give me a challenge').click();
  await enterArena(frame);
  await frame.getByRole('button', { name: /^Again.*level 16/i }).waitFor();
  await frame.waitForFunction(() => {
    if (!window.probe.saved) return false;
    const progress = JSON.parse(window.probe.saved).records.find(
      (row) => row.key === 'hoof-and-yeet:fury',
    );
    return progress?.text && JSON.parse(progress.text).data.run?.stop === 15;
  });
}

function timingOf(payload) {
  const row = JSON.parse(payload).records.find(
    (item) => item.key === 'hoof-and-yeet:fury',
  );
  const { run } = JSON.parse(row.text).data;
  assert.equal(run.stop, 15);
  return {
    revision: row.revision,
    run: run.clock.runTicks,
    level: run.clock.levelTicks,
  };
}

async function pauseCheckpoint(frame, page) {
  const draws = await frame.evaluate(() => window.probe.draws);
  await page.keyboard.press('KeyD');
  await frame.waitForFunction((n) => window.probe.draws > n + 180, draws);
  const pause = await frame.evaluate(() => {
    const p = window.probe;
    const before = p.saved;
    const writes = p.events.length;
    p.pause();
    return {
      before,
      saved: p.saved,
      changes: p.events.slice(writes),
      draws: p.draws,
    };
  });
  assert.deepEqual(pause.changes, ['write']);
  assert.ok(Buffer.byteLength(pause.saved) <= 65536);
  const from = timingOf(pause.before);
  const to = timingOf(pause.saved);
  assert.ok(to.revision > from.revision);
  assert.ok(to.run > from.run && to.level > from.level);
  assert.equal(to.run - from.run, to.level - from.level);
  const held = await frame.evaluate(async () => {
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    );
    return {
      held: document.body.inert,
      draws: window.probe.draws,
      saved: window.probe.saved,
    };
  });
  assert.deepEqual(held, {
    held: true,
    draws: pause.draws,
    saved: pause.saved,
  });
}

async function restored(frame, page, kind) {
  const entry = frame.getByRole('button', { name: /Keep kicking.*level 16/i });
  await expect(entry).toBeVisible({ timeout });
  await expect(button(frame, 'Sound off')).toBeVisible();
  await entry.tap();
  await expect(button(frame, 'Pause')).toBeVisible({ timeout });
  await pauseCheckpoint(frame, page);
  if (kind === 'evict') return;
  await frame.evaluate(() => window.probe.resume());
  const back = button(frame, 'Back to the violence');
  await back.tap();
  await button(frame, 'Pause').tap();
  await expect(back).toBeVisible();
}

/** Exercise only player controls inside the served, production ZIP. */
export async function playPortal(kind, page, frame) {
  if (kind === 'fresh') return firstSwing(frame, page);
  if (kind === 'hold') {
    await switches(frame);
    await interruptMenu(page, frame);
    await fight(frame, page);
    await campaign(frame);
  } else if (kind === 'restore' || kind === 'evict')
    await restored(frame, page, kind);
  else if (kind === 'failed') await watchTouch(frame, page);
}
