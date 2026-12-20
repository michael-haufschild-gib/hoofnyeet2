import { expect, test } from '@playwright/test';
import type { RenderHost } from '../../../../../packages/render/src/index';
import { createFury } from '../../../src/sim/sim';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  furyState,
  prepare,
  seekTick,
  startRun,
  tapsIn,
} from '../fury-fixtures';

test.use({ viewport: { width: 568, height: 320 }, hasTouch: true });

test('the flat next door burns into view behind Buttercup and both loaded bosses during a nuclear backfire', async ({
  page,
  context,
}) => {
  const seed = 13;
  const run = createFury({ seed }).checkpoint;
  run.stop = 19;
  // The crowd catches the bot while it saves the nuke. Earn the revive before the pair arrives.
  run.perks.push('defib');
  const fight = recordFury(
    { seed, resume: run },
    (s, press) => {
      // Bank the blast for the headliners even when a last straggler comes within reach.
      if (s.meter.armed && s.meter.weapon === 'nuke') return;
      perfectBot(s, press);
    },
    (s) => s.phase === 'boss',
  );
  expect(fight.state.phase).toBe('boss');
  expect(fight.state.meter).toMatchObject({ armed: true, weapon: 'nuke' });
  const taps = tapsIn(fight);
  taps.push([fight.end + 24, 'L']);
  await prepare(context, {
    save: { run, tutorialDone: true },
    boot: { seed, hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, fight.end + 96, taps);
  const s = await furyState(page);
  const bosses = s.enemies.filter((e) => e.kind === 'boss');
  expect(bosses.map((e) => e.actor)).toEqual(['maitre', 'shitbeard']);
  expect(bosses.map((e) => e.intercepted?.damage)).toEqual([2, 12]);
  const bill = ['pony', ...bosses.map((e) => e.actor)];
  const layers = await page.evaluate((cast) => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    const root = host.stage.children;
    const tear = root.findIndex((layer) =>
      layer.filters?.some((f) => f.enabled),
    );
    const exposed = cast.filter((name) =>
      root.some(
        (layer, i) => i > tear && layer.getChildByLabel(name, true)?.visible,
      ),
    );
    return { tear, exposed };
  }, bill);
  expect(layers.tear).toBeGreaterThanOrEqual(0);
  expect(layers.exposed).toEqual(bill);
});
