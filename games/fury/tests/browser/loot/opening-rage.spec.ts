import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { decodeSave } from '../../../../../packages/core/src/index';
import { FURY_SAVE } from '../../../src/save/save';
import { rampage } from '../../../src/sim/combat/slay';
import { STEP } from '../../../src/sim/tuning';
import {
  continueSaved,
  furyState,
  prepare,
  runPlaying,
  seekTick,
} from '../fury-fixtures';
import { applied, stampHeldInputs } from '../fury-probes';
import { mountStandardPad } from '../arena/controller';
import { freshOpeningKick, shopWithRampage } from './booth';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
for (const method of ['keyboard', 'mouse', 'touch', 'pad'] as const) {
  test(`Continue keeps 449 ticks through pause until a fresh ${method} hoof and never extends them on another press`, async ({
    page,
    context,
  }) => {
    const raw = readFileSync(
      'games/fury/tests/fixtures/fury-save-v19.json',
      'utf8',
    );
    const save = decodeSave(FURY_SAVE, () => raw).value;
    await prepare(context, { boot: { seed: 11, hold: true } });
    if (method === 'pad') await mountStandardPad(page);
    await continueSaved(page, save, 53);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.getByRole('button', { name: 'Back to the violence' }).click();
    await runPlaying(page);
    await seekTick(page, 185);
    const before = await furyState(page);
    expect(before.phase).toBe('wave');
    expect(before.checkpoint.rampage?.ticks).toBe(449);
    expect(rampage(before)).toBe(false);
    expect(Math.round(before.meter.until / STEP) - before.step).toBe(449);
    await stampHeldInputs(page);
    await freshOpeningKick(page, method);
    await seekTick(page, 187);
    const first = await furyState(page);
    expect((await applied(page)).at(-1)).toBe('L');
    expect(rampage(first)).toBe(true);
    expect(Math.round((first.meter.until - first.pony.aimedAt) / STEP)).toBe(
      449,
    );
    await seekTick(page, 209);
    await freshOpeningKick(page, method);
    await seekTick(page, 213);
    const second = await furyState(page);
    expect(second.pony.aimedAt).toBeGreaterThan(first.pony.aimedAt);
    expect(second.meter.until).toBe(first.meter.until);
  });
}

for (const method of ['mouse', 'pad'] as const) {
  test(`a fresh ${method} hoof starts the carried Rampage after a normal perk purchase and the entire reveal`, async ({
    page,
  }) => {
    expect(await shopWithRampage(page, method)).toBe(474 - 216);
  });
}
