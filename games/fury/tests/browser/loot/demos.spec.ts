import { expect, test, type Locator } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import { mountStandardPad, sampleFramePad } from '../arena/controller';
import { furyState } from '../fury-fixtures';
import { prizeBooth } from './booth';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

// Skip the long run-up, then let the real CSS animations cross the boundary together.
async function playTurns(demos: Locator, count: number) {
  for (let i = 0; i < count; i++) {
    await demos.evaluateAll((reels) => {
      const sheep = reels[0]?.querySelector('.fury-bowler');
      const roll = sheep?.getAnimations()[0];
      if (!sheep || !roll || roll.playState !== 'running')
        throw new Error('The bowler stopped early');
      const period = Number(roll.effect?.getTiming().duration);
      const next = Math.floor(Number(roll.currentTime) / period) + 1;
      return new Promise<void>((resolve) => {
        sheep.addEventListener('animationiteration', () => resolve(), {
          once: true,
        });
        for (const reel of reels)
          for (const action of reel.getAnimations({ subtree: true }))
            action.currentTime = next * period - 80;
      });
    });
  }
}

function countPoses(demos: Locator, state: 'running' | 'paused') {
  return demos.evaluateAll(
    (reels, wanted) =>
      reels.map((reel, i) => {
        const actions = reel.getAnimations({ subtree: true });
        return actions.filter((action) => {
          if (action.playState !== wanted) return false;
          if (wanted === 'running') return true;
          const phase = action.effect?.getComputedTiming().progress;
          return (
            typeof phase === 'number' &&
            (i === 0 ? phase <= 0.06 : phase >= 0.61)
          );
        }).length;
      }),
    state,
  );
}

test('the opening prizes rest together between acts, wake on intent and take the first tap while resting', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mountStandardPad(page);
  const run = createFury({ seed: 17 }).checkpoint;
  run.tries = 1;
  const { prizes, cards } = await prizeBooth(page, run);
  const demos = prizes.locator('.fury-demo');
  const heading = prizes.getByRole('heading', { name: 'Loot the corpse' });
  const moving = () =>
    expect.poll(() => countPoses(demos, 'running')).toEqual([3, 2, 4]);
  const rest = async () => {
    await moving();
    await playTurns(demos, 3);
    await expect.poll(() => countPoses(demos, 'paused')).toEqual([3, 2, 4]);
  };
  await sampleFramePad(page);
  await moving();
  await playTurns(demos, 2);
  await page.keyboard.press('Shift');
  await rest();
  await expect(prizes.locator('.fury-paper-act')).toHaveCSS(
    'animation-play-state',
    'running',
  );

  await sampleFramePad(page, 15);
  await sampleFramePad(page);
  await expect(cards.first()).toBeFocused();
  await rest();
  await page.keyboard.press('Shift');
  await rest();
  await heading.hover();
  await rest();
  await heading.tap();
  await rest();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await expect(prizes).toBeFocused();
  await rest();
  await cards.last().tap();
  expect(await furyState(page)).toMatchObject({
    phase: 'travel',
    perks: ['frog'],
    rerolls: 0,
  });
});
