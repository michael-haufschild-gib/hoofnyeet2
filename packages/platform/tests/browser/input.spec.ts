import { expect, test } from '@playwright/test';
import { fixture, openPlatformPage, pageErrors } from './page.ts';

/** Where the CDP touch points land: the left and right halves of the 1280 × 720 window, and its side edges. */
const LEFT = { x: 300, y: 500 };
const RIGHT = { x: 980, y: 500 };

test.use({ viewport: { width: 1280, height: 720 } });

test('mapped keys press once per keydown with their event stamp, repeats and Ctrl chords never press, and Escape pauses', async ({
  page,
}) => {
  const errors = pageErrors(page);
  await openPlatformPage(page);
  await page.keyboard.down('KeyF');
  await page.keyboard.down('KeyF');
  await page.keyboard.up('KeyF');
  await page.keyboard.press('KeyJ');
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyJ');
  await page.keyboard.up('Control');
  await page.keyboard.press('Escape');
  expect(await fixture(page, 'events')).toEqual([
    'gesture keydown',
    'action "L"',
    'gesture keydown',
    'gesture keydown',
    'action "R"',
    'gesture keydown',
    'gesture keydown',
    'gesture keydown',
    'pause',
  ]);
  const stamps = (await fixture(page, 'stamps')) as {
    eventMs: number;
    nowMs: number;
  }[];
  expect(stamps).toHaveLength(2);
  for (const { eventMs, nowMs } of stamps) {
    expect(eventMs).toBeGreaterThan(0);
    expect(eventMs).toBeLessThanOrEqual(nowMs);
    expect(nowMs - eventMs).toBeLessThan(1000);
  }
  expect(errors).toEqual([]);
});

test('a key whose keyup was lost presses again after the window blurs, and a held key without the repeat flag does not', async ({
  page,
}) => {
  await openPlatformPage(page);
  await page.evaluate(() => {
    const key = () =>
      new KeyboardEvent('keydown', {
        code: 'KeyF',
        bubbles: true,
        cancelable: true,
      });
    window.dispatchEvent(key());
    window.dispatchEvent(key());
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(key());
  });
  expect(await fixture(page, 'events')).toEqual([
    'gesture keydown',
    'action "L"',
    'gesture keydown',
    'life blur visible',
    'gesture keydown',
    'action "L"',
  ]);
});

test('two pointers held down at once each press their zone, with no pointerup between, and a right click presses nothing', async ({
  page,
}) => {
  await openPlatformPage(page);
  await page.evaluate(
    ({ left, right }) => {
      const stage = document.getElementById('stage');
      const down = (pointerId: number, x: number, button = 0) =>
        stage?.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId,
            pointerType: button === 0 ? 'touch' : 'mouse',
            button,
            buttons: button === 0 ? 1 : 2,
            clientX: x,
            clientY: 500,
            bubbles: true,
            cancelable: true,
          }),
        );
      down(11, left);
      down(12, right);
      down(13, left);
      down(14, left, 2);
    },
    { left: LEFT.x, right: RIGHT.x },
  );
  expect(await fixture(page, 'events')).toEqual([
    'gesture pointerdown',
    'action "L"',
    'gesture pointerdown',
    'action "R"',
    'gesture pointerdown',
    'action "L"',
    'gesture pointerdown',
  ]);
});

test('a mouse click on the stage presses its zone between the pointerdown gesture and the click, and one on the menu button presses nothing', async ({
  page,
}) => {
  await openPlatformPage(page);
  await page.mouse.click(RIGHT.x, RIGHT.y);
  await page.locator('#menu').click();
  expect(await fixture(page, 'events')).toEqual([
    'gesture pointerdown',
    'action "R"',
    'gesture pointerup',
    'gesture click',
    'gesture pointerdown',
    'gesture pointerup',
    'gesture click',
  ]);
});

test('mapped mouse clicks and chords press once per button, and primary clicks on the two pads take their own actions', async ({
  page,
}) => {
  const errors = pageErrors(page);
  await openPlatformPage(page);
  await fixture(page, 'bindMouse');
  await page.mouse.click(RIGHT.x, RIGHT.y);
  await page.mouse.click(LEFT.x, LEFT.y, { button: 'right' });
  await page.mouse.click(LEFT.x, LEFT.y, { button: 'middle' });
  await page.mouse.click(1170, 640);
  await page.mouse.click(640, 640);
  await page.mouse.move(LEFT.x, LEFT.y);
  await page.mouse.down();
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(RIGHT.x, RIGHT.y);
  await page.mouse.up({ button: 'right' });
  await page.mouse.down({ button: 'middle' });
  await page.mouse.up({ button: 'middle' });
  await page.mouse.up();
  await page.locator('#menu').click();
  const stamps = (await fixture(page, 'stamps')) as { action: string }[];
  expect(stamps.map(({ action }) => action)).toEqual([
    'L',
    'R',
    'S',
    'R',
    'S',
    'L',
    'R',
    'S',
  ]);
  expect(errors).toEqual([]);
});

test('mapped right and middle clicks keep their browser defaults on nested controls, outside the stage and after unbinding', async ({
  page,
}) => {
  await openPlatformPage(page);
  await fixture(page, 'bindMouse');
  const defaults = (selector: string) =>
    page.locator(selector).evaluate((target) => {
      const { left, top } = target.getBoundingClientRect();
      const allowed = (type: string, button: number) =>
        target.dispatchEvent(
          new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            button,
            clientX: left + 5,
            clientY: top + 5,
          }),
        );
      return [
        allowed('contextmenu', 2),
        allowed('mousedown', 1),
        allowed('auxclick', 1),
      ];
    });
  expect(await defaults('#stage')).toEqual([false, false, false]);
  expect(await defaults('#menu')).toEqual([true, true, true]);
  expect(await defaults('body')).toEqual([true, true, true]);
  await fixture(page, 'unbind');
  expect(await defaults('#stage')).toEqual([true, true, true]);
  expect(await fixture(page, 'stamps')).toEqual([]);
});

test('two fingers on the two zones both press, each captured while it is down, and neither stays captured once the touches are cancelled', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'touches are sent through Chromium CDP',
  );
  const errors = pageErrors(page);
  await openPlatformPage(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 5,
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ ...LEFT, id: 1 }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { ...LEFT, id: 1 },
      { ...RIGHT, id: 2 },
    ],
  });
  await expect
    .poll(() => fixture(page, 'events'))
    .toEqual([
      'gesture pointerdown',
      'action "L"',
      'gesture pointerdown',
      'action "R"',
    ]);
  const pressed = (await fixture(page, 'pointers')) as number[];
  expect(pressed).toHaveLength(2);
  expect(await fixture(page, 'captured')).toEqual(pressed);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchCancel',
    touchPoints: [],
  });
  await expect.poll(() => fixture(page, 'captured')).toEqual([]);
  expect(errors).toEqual([]);
});

test('a touch starting within 20 px of a side edge has its default prevented and still presses its zone; one inside does not', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'touches are sent through Chromium CDP',
  );
  await openPlatformPage(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 5,
  });
  for (const x of [5, 1275, 640]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: 600, id: 1 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  }
  await expect.poll(() => fixture(page, 'edges')).toEqual([true, true, false]);
  const actions = ((await fixture(page, 'events')) as string[]).filter((line) =>
    line.startsWith('action'),
  );
  expect(actions).toEqual(['action "L"', 'action "R"', 'action "R"']);
});

test('dispose releases the pointer still held and removes the container style, the safe-area probe and every listener, so presses do nothing afterwards', async ({
  page,
}) => {
  await openPlatformPage(page);
  expect(
    await page
      .locator('#stage')
      .evaluate((stage) => stage.style.getPropertyValue('touch-action')),
  ).toBe('none');
  await page.mouse.move(LEFT.x, LEFT.y);
  await page.mouse.down();
  const pressed = (await fixture(page, 'pointers')) as number[];
  expect(pressed).toHaveLength(1);
  expect(await fixture(page, 'captured')).toEqual(pressed);
  expect(await fixture(page, 'dispose')).toEqual({
    touchAction: '',
    children: 1,
    captured: [],
  });
  await page.mouse.up();
  await fixture(page, 'forget');
  await page.keyboard.press('KeyF');
  await page.mouse.click(LEFT.x, LEFT.y);
  expect(await fixture(page, 'events')).toEqual([]);
});
