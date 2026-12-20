import { expect, test, type Locator } from '@playwright/test';
import { continueToTray, titleBook } from '../fury-fixtures';

test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

function pad(sheet: Locator, name: string) {
  return sheet.getByRole('button', { name, exact: true });
}

async function phoneScore(sheet: Locator, ready: string) {
  await expect(sheet.locator('.fury-steps li b')).toHaveText([
    'POWER',
    'YEET',
    'POWERYEET',
    'HOOFYEET',
    'POWERSPECIAL',
    'POWER',
    'HOOFYEET',
    'POWERSPECIAL',
    'SPECIAL',
  ]);
  await expect(sheet).not.toContainText(/arrows|mouse|Left click|↑|↓|→|←/);
  await expect(sheet.locator('kbd:visible')).toHaveCount(0);
  await expect(sheet.locator('.fury-receipt')).toContainText(ready);
}

async function fits(screen: Locator) {
  const page = screen.page();
  for (const size of [
    { width: 320, height: 480 },
    { width: 430, height: 435 },
    { width: 512, height: 520 },
    { width: 539, height: 345 },
    { width: 390, height: 844 },
    { width: 568, height: 320 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    const overflow = () =>
      screen.evaluate((root) => {
        const nodes = [
          root,
          ...root.querySelectorAll(
            '.fury-steps b span, .fury-drums button, .fury-receipt, .fury-practice-take h2',
          ),
        ];
        return nodes
          .filter(
            (n) =>
              n.scrollWidth > n.clientWidth + 1 ||
              n.scrollHeight > n.clientHeight + 1,
          )
          .map((n) => n.getAttribute('class') || n.textContent);
      });
    await expect.poll(overflow, { message: JSON.stringify(size) }).toEqual([]);
    await expect(screen.getByRole('button').last()).toBeInViewport({
      ratio: 1,
    });
  }
}

test('a touch player reads the same button names on the first unlock ticket and its Practice floor', async ({
  page,
}) => {
  await continueToTray(page, 18);
  await page.getByRole('button', { name: /New POWER 1 ·/ }).tap();
  const award = page.getByRole('dialog', { name: 'Contempt of Hoof' });
  const words = ['HOOF', 'HOOF', 'POWER', 'SPECIAL'];
  await expect(award.locator('.fury-steps li b')).toHaveText(words);
  await pad(award, 'Practice').tap();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(floor.locator('.fury-steps li b')).toHaveText(words);
  await pad(floor, 'HOOF').tap();
  await expect(floor.locator('.fury-steps i').first()).toHaveText('HOOF');
  await expect(floor.locator('[aria-current="step"] small')).toHaveText('2');
});

test('Factory Reset keeps named thumb pairs and tap feedback legible through rotation', async ({
  page,
}) => {
  await (await titleBook(page)).tap();
  const book = page.getByRole('dialog', { name: 'Moves' });
  await pad(book, 'All 50').tap();
  await book.getByRole('button', { name: /Factory Reset/ }).tap();
  await phoneScore(book, 'One box at a time. Tap pairs together.');
  await fits(book);
  await pad(book, 'Practice').tap();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(floor.locator('.fury-drums button')).toHaveText([
    'HOOF',
    'POWER',
    'SPECIAL',
    'YEET',
  ]);
  await phoneScore(floor, 'Tap POWER');
  await expect(floor.locator('.fury-receipt')).toContainText(
    '350 ms to next tap · Pairs within 33 ms',
  );
  await expect(pad(floor, 'POWER')).toHaveAttribute('data-cue', 'true');
  await fits(floor);
  await pad(floor, 'YEET').tap();
  await expect(floor.locator('.fury-steps i').first()).toHaveText('YEET');
  await expect(floor.locator('.fury-receipt')).toContainText(
    'You pressed YEET',
  );
});
