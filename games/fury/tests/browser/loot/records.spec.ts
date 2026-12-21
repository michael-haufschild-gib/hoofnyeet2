import { test } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import { REALMS, standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import { FEATS } from '../../../src/sim/gear/feats';
import { stampId, gradeId } from '../../../src/sim/gear/tour';
import { expect, prepare } from '../fury-fixtures';

test('the rap sheet preserves the best rank, names missing charges and returns focus after a rotated read', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 11 }).checkpoint;
  run.stop = 24;
  await prepare(context, {
    save: {
      run,
      feats: [
        'paste',
        stampId('farm'),
        gradeId('farm', 'S'),
        gradeId('farm', 'B'),
      ],
    },
    boot: { hold: true },
  });
  await page.goto('/');
  await expect(page.locator('.fury-postcard b')).toHaveText(
    venueAt(standardRoute(), run.stop).title,
  );
  await page.setViewportSize({ width: 320, height: 568 });
  const open = page.getByRole('button', { name: /Rap sheet/ });
  await open.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Rap sheet' });
  const back = sheet.getByRole('button', { name: 'Back' });
  await expect(back).toBeFocused();
  const cards = sheet.getByRole('listitem');
  await expect(cards).toHaveCount(REALMS.length);
  await expect(cards.first()).toContainText('Best rank S');
  await expect(cards.first()).toContainText('Souvenir collected');
  await expect(cards.last()).toContainText('No souvenir yet');
  await expect(sheet).toContainText(
    '1 of ' + REALMS.length + ' worlds at rank S',
  );
  await back.press('End');
  await expect(cards.last()).toBeInViewport({ ratio: 1 });
  await expect(back).toBeInViewport({ ratio: 1 });
  const charges = sheet.getByRole('button', {
    name: 'Offences 1/' + FEATS.length,
  });
  const top = () => sheet.evaluate((el) => el.scrollTop);
  await charges.press('Enter');
  await expect(charges).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(top).toBe(0);
  await expect(cards).toHaveCount(FEATS.length);
  await expect(cards.first()).toContainText('Paste Maker');
  await expect(cards.first()).toContainText('On record');
  await expect(cards.last()).toContainText('Not earned');
  const atEnd = async () => {
    const remaining = await sheet.evaluate(
      (el) => el.scrollHeight - el.clientHeight - el.scrollTop,
    );
    expect(Math.abs(remaining)).toBeLessThan(1);
    await expect(cards.last()).toBeInViewport({ ratio: 1 });
    await expect(back).toBeInViewport({ ratio: 1 });
    await expect(charges).toBeFocused();
  };
  await page.setViewportSize({ width: 568, height: 320 });
  await charges.press('End');
  await atEnd();
  await page.keyboard.press('Home');
  expect(await top()).toBe(0);
  await expect(cards.first()).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.keyboard.press('End');
  await atEnd();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.keyboard.press('Home');
  expect(await top()).toBe(0);
  await page.keyboard.press('ArrowDown');
  expect(await top()).toBeGreaterThan(0);
  await page.keyboard.press('ArrowUp');
  expect(await top()).toBe(0);
  await page.keyboard.press('End');
  await atEnd();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(page.getByRole('region', { name: 'Arena' })).toHaveCount(0);
});
