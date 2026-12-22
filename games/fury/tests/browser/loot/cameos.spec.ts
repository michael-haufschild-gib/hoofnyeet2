import { expect, test, type Locator } from '@playwright/test';
import {
  continueToTray,
  furyState,
  prepare,
  runPlaying,
} from '../fury-fixtures';
import { fifthFuneral } from './booth';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

// Seek the joint group together. Let the CSS clock drive the actual wrap.
async function threeTurns(print: Locator, cue: string) {
  for (let i = 0; i < 3; i++) {
    await print.evaluate((node, name) => {
      if (!(node instanceof HTMLElement)) throw new Error('Missing portrait');
      const tracks = node.getAnimations({ subtree: true });
      const lead = tracks.find(
        (a) => a instanceof CSSAnimation && a.animationName === name,
      );
      if (!lead || lead.playState !== 'running')
        throw new Error('Expected live ' + name);
      const period = Number(lead.effect?.getTiming().duration);
      const lap = Math.floor(Number(lead.currentTime) / period) + 1;
      return new Promise<void>((done) => {
        const passed = (event: AnimationEvent) => {
          if (event.animationName !== name) return;
          node.removeEventListener('animationiteration', passed);
          done();
        };
        node.addEventListener('animationiteration', passed);
        for (const track of tracks) {
          if (track.effect?.getTiming().duration === period)
            track.currentTime = lap * period - 100;
        }
      });
    }, cue);
  }
}

function cast(print: Locator) {
  return print.evaluate((node) =>
    node
      .getAnimations({ subtree: true })
      .flatMap((track) =>
        track instanceof CSSAnimation &&
        track.effect?.getTiming().iterations === Infinity
          ? [track.animationName + ' ' + track.playState]
          : [],
      )
      .sort(),
  );
}

test('the fifth stop funeral settles the hat and stars, keeps kicking and reprises on focus', async ({
  page,
}) => {
  const report = await fifthFuneral(page);
  const print = report.locator('.fury-paper-act');
  const awake = [
    'fury-concussed running',
    'fury-constellation running',
    'fury-flounder running',
    'fury-loose-helmet running',
  ];
  await expect.poll(() => cast(print)).toEqual(awake);
  await threeTurns(print, 'fury-loose-helmet');
  await expect
    .poll(() => cast(print))
    .toEqual([
      'fury-concussed running',
      'fury-constellation paused',
      'fury-flounder running',
      'fury-loose-helmet paused',
    ]);
  await expect(print.locator('.fury-portrait')).toHaveCSS(
    'clip-path',
    /^polygon/,
  );
  for (const part of ['stars', 'hat', 'kick']) {
    const joint = print.locator('[data-cut="' + part + '"]');
    await expect(joint).toHaveCSS('display', 'block');
    await expect(joint).toHaveCSS('clip-path', /^polygon/);
  }
  await expect(report.getByText('B.R.B.', { exact: true })).toBeInViewport();
  await report.getByRole('button', { name: 'Title' }).focus();
  await expect.poll(() => cast(print)).toEqual(awake);
  await report.getByRole('button', { name: /^Again/ }).tap();
  await runPlaying(page);
});

test('the first ribbon rests its stars while the tail waves and the first directional key brings the stars back', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await continueToTray(page, 0);
  const tray = page.getByRole('region', { name: 'Choose a perk' });
  const print = tray.locator('.fury-paper-act');
  const stars = print.locator('[data-cut="stars"]');
  const tail = print.locator('[data-cut="tail"]');
  await expect(stars).toHaveCSS('animation-play-state', 'running');
  await threeTurns(print, 'fury-constellation');
  await expect(stars).toHaveCSS('animation-play-state', 'paused');
  await expect(tail).toHaveCSS('animation-play-state', 'running');
  await page.keyboard.press('ArrowRight');
  await expect(tray.locator('.fury-perk').first()).toBeFocused();
  await expect(stars).toHaveCSS('animation-play-state', 'running');
  await page.keyboard.press('Enter');
  expect(await furyState(page)).toMatchObject({
    phase: 'travel',
    perks: ['pinball'],
  });
});

test('the rap sheet keeps changing expression at rest, wakes on a tab tap and respects reduced motion', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await prepare(context, { boot: { seed: 11, hold: true } });
  await page.goto('/');
  await page.getByRole('button', { name: /Rap sheet/ }).tap();
  const sheet = page.getByRole('dialog', { name: 'Rap sheet' });
  const photo = sheet.locator('.fury-suspect i');
  const awake = ['fury-fidget running', 'fury-pop running'];
  await expect.poll(() => cast(photo)).toEqual(awake);
  await threeTurns(photo, 'fury-fidget');
  await expect
    .poll(() => cast(photo))
    .toEqual(['fury-fidget paused', 'fury-pop running']);
  await photo.evaluate((node) => {
    const face = node
      .getAnimations({ subtree: true })
      .find((a) => a instanceof CSSAnimation && a.animationName === 'fury-pop');
    if (!face) throw new Error('Missing expression');
    face.currentTime = Number(face.currentTime) + 2000;
  });
  const offences = sheet.getByRole('button', { name: /Offences/ });
  await offences.tap();
  await expect(offences).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => cast(photo)).toEqual(awake);
  const separation = await photo.evaluate((node) => {
    const times = node
      .getAnimations({ subtree: true })
      .filter((a) => a.effect?.getTiming().iterations === Infinity)
      .map((a) => Number(a.currentTime));
    return Math.max(...times) - Math.min(...times);
  });
  expect(separation).toBeLessThan(200);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => cast(photo)).toEqual([]);
});
