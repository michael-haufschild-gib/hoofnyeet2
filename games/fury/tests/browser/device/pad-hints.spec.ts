import { expect, test, type Locator, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { DEMOLITION_GO } from '../../../src/sim/demolition';
import { createFury } from '../../../src/sim/sim';
import { soldOutLesson } from '../loot/booth';
import {
  keepKickingWithPad,
  mountStandardPad,
  sampleFramePad,
} from '../arena/controller';
import {
  continueSaved,
  continueToTray,
  furyState,
  prepare,
  prepareDoubles,
  runPlaying,
  seekTick,
  tapsIn,
  titleBook,
} from '../fury-fixtures';

const phone = test.extend({
  hasTouch: true,
  viewport: { width: 320, height: 480 },
});
const early = ['LB / L1', 'A / ✕', 'RB / R1'];
const earned = ['LB / L1', 'LT / L2', 'A / ✕', 'RB / R1'];
const factoryReset = [
  'LT',
  'RB',
  'LTRB',
  'LBRB',
  'LTA',
  'LT',
  'LBRB',
  'LTA',
  'A',
];

async function press(page: Page, key: number) {
  await sampleFramePad(page, key);
  await sampleFramePad(page);
}

async function guideLabels(guide: Locator, power: boolean) {
  await expect(guide.locator('.fury-method')).toHaveText(
    /D-pad.*A.*B.*back.*Start.*pause/i,
    { useInnerText: true },
  );
  await expect(guide.locator('.fury-pad-key:visible')).toHaveText(
    power ? earned : early,
  );
  await expect(guide.locator('kbd:visible, .fury-click:visible')).toHaveCount(
    0,
  );
  const rows = guide.getByRole('listitem');
  await expect(rows.first()).toContainText('Left shoulder');
  await expect(rows.last()).toContainText('Right shoulder');
  if (power) await expect(rows.nth(1)).toContainText('Left trigger');
}

const screens = [
  [320, 480],
  [568, 320],
  [800, 450],
  [1280, 720],
] as const;

async function readAt(
  sheet: Locator,
  selector: string,
  sizes: readonly (readonly [number, number])[] = screens,
) {
  for (const [width, height] of sizes) {
    await sheet.page().setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          sheet.evaluate((dialog, pick) => {
            const cut = [...dialog.querySelectorAll(pick)].filter((el) => {
              const box = el.getBoundingClientRect();
              return (
                box.width > 0 &&
                (box.top < -1 ||
                  box.left < -1 ||
                  box.right > innerWidth + 1 ||
                  box.bottom > innerHeight + 1 ||
                  el.scrollWidth > el.clientWidth + 1 ||
                  el.scrollHeight > el.clientHeight + 1)
              );
            });
            if (dialog.scrollWidth > dialog.clientWidth + 1) cut.push(dialog);
            return cut.map((el) => ({
              name: el.className,
              label: el.textContent,
              width: el.scrollWidth - el.clientWidth,
              height: el.scrollHeight - el.clientHeight,
              bounds: el.getBoundingClientRect().toJSON(),
            }));
          }, selector),
        { message: width + ' × ' + height },
      )
      .toEqual([]);
  }
}

const guideItems =
  '.fury-method,.fury-bindings li,.fury-pad-key,.fury-charge-tip,.fury-play';

for (const [device, caps, menu] of [
  [
    'DualSense Wireless Controller',
    ['L1', 'L2', '✕', 'R1'],
    '○ Back · Options',
  ],
  ['Steam Deck', ['L1', 'L2', 'A', 'R1'], 'B Back · Menu'],
  ['Xbox Wireless Controller', ['LB', 'LT', 'A', 'RB'], 'B Back · Menu'],
] as const) {
  phone(
    `the ${device} guide, paired score and rehearsal show the same markings`,
    async ({ page }) => {
      await mountStandardPad(page, device);
      const moves = await titleBook(page);
      await page.getByRole('button', { name: 'Controls' }).tap();
      const guide = page.getByRole('dialog', { name: 'Controls' });
      await press(page, 6);
      await expect(guide.locator('.fury-pad-key')).toHaveText([...caps]);
      await expect(guide.locator('.fury-method')).toContainText(menu);
      await readAt(guide, guideItems);
      await press(page, 1);
      await moves.tap();
      const book = page.getByRole('dialog', { name: 'Moves' });
      await book.getByRole('button', { name: 'All 50' }).tap();
      await book.getByRole('button', { name: /Factory Reset/ }).tap();
      await press(page, 4);
      const [l, p, s, r] = caps;
      const chart = [p, r, p + r, l + r, p + s, p, l + r, p + s, s];
      await expect(book.locator('.fury-steps b')).toHaveText(chart);
      await press(page, 0);
      const floor = page.getByRole('dialog', { name: 'Practice' });
      await expect(floor.locator('.fury-drums .fury-pad-only')).toHaveText([
        ...caps,
      ]);
      await expect(floor.locator('.fury-steps b')).toHaveText(chart);
      await readAt(floor, '.fury-steps b span,.fury-drums small');
      await floor.getByRole('heading').tap();
      await expect(floor.locator('.fury-steps b').first()).toHaveText('POWER');
    },
  );
}

phone(
  'a controller on a level 19 phone shows three buttons until touch retakes the guide',
  async ({ page, context }) => {
    const run = { ...createFury({ seed: 11 }).checkpoint, stop: 18 };
    await prepare(context, { save: { run }, boot: { hold: true } });
    await mountStandardPad(page);
    await page.goto('/');
    const open = page.getByRole('button', { name: 'Controls' });
    await open.tap();
    const guide = page.getByRole('dialog', { name: 'Controls' });
    await expect(guide).toContainText('Tap either side');
    await expect(guide.locator('kbd, [aria-keyshortcuts]')).toHaveCount(0);
    await press(page, 6);
    await guideLabels(guide, false);
    await expect(guide).not.toContainText('POWER');
    await expect(guide).toContainText('Land 10 kicks.');
    await guide.getByRole('heading', { level: 2 }).tap();
    await expect(guide.locator('.fury-method')).toHaveText(/Tap either side/, {
      useInnerText: true,
    });
    await expect(guide.locator('.fury-pad-key:visible,kbd')).toHaveCount(0);
    await guide.getByRole('button', { name: 'Back' }).tap();
    await expect(open).toBeFocused();
  },
);

phone(
  'level 20 switches the arena reader and paused chart between four controller buttons and touch without a kick',
  async ({ page, context }) => {
    const run = { ...createFury({ seed: 11 }).checkpoint, stop: 19 };
    await prepare(context, {
      save: { run, tutorialDone: true },
      boot: { hold: true },
    });
    await keepKickingWithPad(page);
    const arena = page.getByRole('region', { name: 'Arena' });
    await expect(arena).toHaveAccessibleDescription(/LB.*HOOF.*RB.*YEET/i);
    await expect(arena).toHaveAccessibleDescription(/LT.*POWER/i);
    await expect(arena).toHaveAccessibleDescription(/15 kicks.*A.*SPECIAL/i);
    await expect(arena).toHaveAccessibleDescription(/Start.*pause/i);
    await expect(arena).not.toHaveAccessibleDescription(
      /mouse|click|arrow|tap/i,
    );
    await press(page, 9);
    await press(page, 15);
    const help = page.getByRole('button', { name: 'Controls' });
    await expect(help).toBeFocused();
    await press(page, 0);
    const guide = page.getByRole('dialog', { name: 'Controls' });
    await guideLabels(guide, true);
    await readAt(guide, guideItems);
    await press(page, 1);
    await expect(help).toBeFocused();
    await press(page, 9);
    await runPlaying(page);
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    await expect(arena).toHaveAccessibleDescription(/Tap HOOF.*Tap POWER/);
    await expect(arena).not.toHaveAccessibleDescription(/LB|LT|mouse|click/);
    expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
  },
);

test('controller takeover restores visible focus after remapping and the first keyboard press restores saved hints', async ({
  page,
  context,
  browserName,
}) => {
  await prepareDoubles(context);
  await mountStandardPad(page);
  await page.goto('/');
  const help = page.getByRole('button', { name: 'Controls' });
  await help.press('Enter');
  const guide = page.getByRole('dialog', { name: 'Controls' });
  const settings = guide.getByRole('button', { name: 'Keyboard & mouse' });
  await settings.press('Enter');
  await page.getByRole('button', { name: 'HOOF key A' }).click();
  await page.keyboard.press('q');
  await page.getByRole('button', { name: 'Save controls' }).press('Enter');
  await expect(settings).toBeFocused();
  await press(page, 4);
  await guideLabels(guide, true);
  const back = guide.getByRole('button', { name: 'Back', exact: true });
  await expect(back).toBeFocused();
  await readAt(guide, guideItems);
  // With full keyboard access off, WebKit uses Option-Tab to include buttons.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(settings).toBeFocused();
  await expect(guide.locator('kbd:visible').first()).toHaveText('Q');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await page.getByRole('button', { name: /Keep kicking/ }).press('Enter');
  await runPlaying(page);
  const arena = page.getByRole('region', { name: 'Arena' });
  await expect(arena).toHaveAccessibleDescription(/Hoof kicks left with Q/);
  await press(page, 14);
  await expect(arena).toHaveAccessibleDescription(/LB.*HOOF/i);
  await page.keyboard.press('Shift');
  await expect(arena).toHaveAccessibleDescription(/Hoof kicks left with Q/);
});

phone(
  'the last move maps both hands to controller buttons and keeps stacked pairs visible during rotation',
  async ({ page }) => {
    await mountStandardPad(page);
    await (await titleBook(page)).tap();
    const book = page.getByRole('dialog', { name: 'Moves' });
    await book.getByRole('button', { name: 'All 50' }).tap();
    await book.getByRole('button', { name: /Factory Reset/ }).tap();
    await expect(book.locator('.fury-steps b').first()).toHaveText('POWER');
    await press(page, 4);
    await expect(
      book.locator('.fury-move-map .fury-pad-only:visible'),
    ).toHaveText(['LB', 'LT', 'A / ✕', 'RB']);
    await expect(book.locator('.fury-steps b')).toHaveText(factoryReset);
    await readAt(
      book,
      '.fury-steps b span,.fury-move-map,.fury-move-invite button',
    );
    await book.getByRole('heading', { name: 'Factory Reset' }).tap();
    await expect(book.locator('.fury-steps b').first()).toHaveText('POWER');
    await expect(book.locator('kbd:visible')).toHaveCount(0);
  },
);

phone(
  'the first POWER award spells out shoulder, trigger and bottom face then returns to thumb names without spending the tray',
  async ({ page }) => {
    await mountStandardPad(page);
    await continueToTray(page, 18);
    const before = await furyState(page);
    await press(page, 15);
    const ticket = page.getByRole('button', { name: /New POWER 1 ·/ });
    await expect(ticket).toBeFocused();
    await press(page, 0);
    const award = page.getByRole('dialog', { name: 'Contempt of Hoof' });
    const boxes = award.locator('.fury-steps b');
    await expect(boxes).toHaveText(['LB', 'LB', 'LT', 'A']);
    await readAt(award, '.fury-steps b span,footer button');
    await award.getByRole('heading').tap();
    await expect(boxes).toHaveText(['HOOF', 'HOOF', 'POWER', 'SPECIAL']);
    await press(page, 1);
    await runPlaying(page);
    await expect(ticket).toBeFocused();
    expect(await furyState(page)).toEqual(before);
  },
);

phone(
  'the sold-out page 50 controller award fits all nine boxes beside the film at the first landscape split',
  async ({ page }) => {
    await mountStandardPad(page);
    const plan = await soldOutLesson(page);
    await seekTick(page, plan.end - 135, tapsIn(plan));
    const ticket = page.getByRole('button', { name: /New POWER 50 ·/ });
    await expect(ticket).toBeVisible();
    await press(page, 15);
    await expect(ticket).toBeFocused();
    await press(page, 0);
    const award = page.getByRole('dialog', { name: 'Factory Reset' });
    await expect(award.locator('.fury-steps b')).toHaveText(factoryReset);
    const calls = award.locator('.fury-steps li .fury-sr');
    await expect(calls.nth(2)).toHaveText('POWER on LT and YEET on RB');
    await expect(calls.nth(3)).toHaveText('HOOF on LB and YEET on RB');
    await expect(calls.nth(4)).toHaveText('POWER on LT and SPECIAL on A');
    await readAt(award, '.fury-steps b,.fury-steps b span,footer button', [
      [520, 320],
      ...screens,
    ]);
    await press(page, 1);
    await runPlaying(page);
    await expect(ticket).toBeFocused();
    expect((await furyState(page)).phase).toBe('clear');
  },
);

phone(
  'a resumed demolition names only the two shoulders while its live countdown reaches GO',
  async ({ page, context }) => {
    const run = createFury({ seed: 11 }).checkpoint;
    run.stop = 30;
    run.clock = { levelTicks: 0, runTicks: 108000, partial: false };
    run.pending = 'demolition';
    await prepare(context, { boot: { hold: true } });
    await mountStandardPad(page);
    await continueSaved(
      page,
      { ...defaultFurySave(), run, tutorialDone: true },
      DEMOLITION_GO - 1,
    );
    const arena = page.getByRole('region', { name: 'Arena' });
    const hint = 'Mash LB for HOOF and RB for YEET!';
    await press(page, 14);
    await expect(arena).toHaveAccessibleDescription(hint + ' 1');
    await seekTick(page, DEMOLITION_GO);
    await expect(arena).toHaveAccessibleDescription(hint + ' GO!');
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    await expect(arena).toHaveAccessibleDescription(
      'Mash HOOF and YEET as fast as possible! GO!',
    );
  },
);
