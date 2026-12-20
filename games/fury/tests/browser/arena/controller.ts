import { expect, type Page } from '@playwright/test';
import { runPlaying } from '../fury-fixtures';

declare global {
  interface Window {
    furyTestPad: { down: number[]; reads: number };
  }
}

/** A neutral standard controller at boot. Browser frames keep polling while the test holds the sim. */
export async function mountStandardPad(page: Page) {
  await page.addInitScript(() => {
    window.furyTestPad = { down: [], reads: 0 };
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        const pad = window.furyTestPad;
        pad.reads++;
        return [
          {
            mapping: 'standard',
            index: 0,
            connected: true,
            timestamp: 0,
            buttons: Array.from({ length: 17 }, (_, button) => ({
              pressed: pad.down.includes(button),
            })),
          },
        ];
      },
    });
  });
}

/** Wait for the real platform to consume a sample before changing the held buttons. */
export async function sampleFramePad(page: Page, ...down: number[]) {
  const previous = await page.evaluate((buttons) => {
    window.furyTestPad.down = buttons;
    return window.furyTestPad.reads;
  }, down);
  await page.waitForFunction(
    (reads) => window.furyTestPad.reads > reads,
    previous,
  );
}

/** Resume the saved tour with A and return the pad to neutral before any kick. */
export async function keepKickingWithPad(page: Page) {
  await mountStandardPad(page);
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: /Keep kicking/ }),
  ).toBeVisible();
  await sampleFramePad(page, 0);
  await runPlaying(page);
  await sampleFramePad(page);
}
