import assert from 'node:assert/strict';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const setting = (page) =>
  page.getByRole('switch', { name: 'Vibration', exact: true });
const pulses = (page) => page.evaluate(() => window.phone.pulses);
const snapshot = (page) => page.evaluate(() => window.phone.records);
const preference = (records) =>
  records.find((entry) => entry.key.endsWith(':vibration'));

async function controls(page) {
  await button(page, 'Controls').tap();
  await page.getByRole('dialog', { name: 'Controls', exact: true }).waitFor();
}

async function switchTo(page, enabled) {
  const toggle = setting(page);
  assert.equal(await toggle.getAttribute('aria-checked'), String(!enabled));
  await toggle.tap();
  await page.waitForFunction((expected) => {
    const pref = window.phone.records.find((entry) =>
      entry.key.endsWith(':vibration'),
    );
    return pref.text && JSON.parse(pref.text).data.enabled === expected;
  }, enabled);
  assert.equal(await toggle.getAttribute('aria-checked'), String(enabled));
  await button(page, 'Back').tap();
}

export async function unavailableMotor(page) {
  await controls(page);
  assert.equal(await setting(page).count(), 0);
  assert.deepEqual(await pulses(page), []);
  const registered = await page.evaluate(() => window.phone.motorRegistered);
  assert.deepEqual(
    await page.evaluate(() =>
      window.phone.calls.filter((key) => key.startsWith('FuryHaptics.')),
    ),
    registered ? ['FuryHaptics.available'] : [],
  );
}

export async function vibrationJourney(page) {
  await controls(page);
  assert.equal(await setting(page).getAttribute('aria-checked'), 'true');
  await button(page, 'Back').tap();
  await button(page, 'Start kicking').tap();
  await button(page, 'Give me a challenge').tap();
  const pause = button(page, 'Pause');
  await pause.waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await pause.tap();
  await controls(page);
  assert.deepEqual(await pulses(page), [], 'normal kicks are silent');
  await button(page, 'Back').tap();
  await button(page, 'Back to the violence').tap();
  await pause.waitFor();
  // Leave the horse unattended for real damage, without any special or boss.
  await page.waitForFunction(() => window.phone.pulses.length > 0);
  await pause.tap();
  await controls(page);
  const first = await pulses(page);
  assert.deepEqual(first, ['MEDIUM'], 'one damage impact');
  await switchTo(page, false);
  await button(page, 'Back to the violence').tap();
  await button(page, 'Title').tap();
  await controls(page);
  assert.deepEqual(
    await pulses(page),
    first,
    'no feedback while disabled through death',
  );
  assert.equal(await setting(page).getAttribute('aria-checked'), 'false');
  const records = await snapshot(page);
  const saved = preference(records);
  assert.deepEqual(JSON.parse(saved.text), {
    version: 1,
    data: { enabled: false },
  });
  assert.equal(
    await page.evaluate(
      () =>
        window.phone.calls.filter((key) => key === 'FuryHaptics.available')
          .length,
    ),
    1,
  );
  return records;
}

export async function vibrationRestore(page) {
  await controls(page);
  const records = await snapshot(page);
  const previous = preference(records);
  // The mirror has a single revision counter for all keys, including boot.
  const last = Math.max(...records.map((entry) => entry.revision));
  await switchTo(page, true);
  const current = preference(await snapshot(page));
  assert.equal(current.revision, last + 1);
  assert.deepEqual(JSON.parse(current.text), {
    version: 1,
    data: { enabled: true },
  });
  Object.assign(previous, current);
  assert.deepEqual(await snapshot(page), records);
  assert.deepEqual(await pulses(page), []);
}
