import assert from 'node:assert/strict';

const surface = '.fury-canvas canvas';
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function report(page, sequence, state) {
  const count = await page.evaluate((value) => window.phone.heat(value), {
    sequence,
    state,
  });
  assert.equal(count, 1, 'one thermal observer');
}

async function replace(page) {
  const old = await page.locator(surface).elementHandle();
  await old.evaluate((canvas) => {
    const loss = canvas
      .getContext('webgl2')
      ?.getExtension('WEBGL_lose_context');
    if (!loss) throw new Error('Missing WebGL loss controls');
    // A new canvas mounts before its textures are ready. Resume only after
    // the first draw to the display, excluding offscreen texture restores.
    const home = canvas.parentElement;
    const observer = new MutationObserver(() => {
      const next = home.querySelector('canvas');
      if (!next || next === canvas) return;
      observer.disconnect();
      const gl = next.getContext('webgl2');
      const draw = gl.drawElements;
      gl.drawElements = (...args) => {
        draw.apply(gl, args);
        if (gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)) return;
        Reflect.deleteProperty(gl, 'drawElements');
        window.phone.repainted = true;
      };
    });
    observer.observe(home, { childList: true });
    loss.loseContext();
  });
  // Leave the context lost. The recovery deadline must make another canvas.
  await page.waitForFunction((canvas) => !canvas.isConnected, old);
  await old.dispose();
  await page.waitForFunction(() => window.phone.repainted);
  await button(page, 'Back to the violence').waitFor();
}

export async function thermalJourney(page) {
  const play = button(page, 'Start kicking');
  await play.waitFor();
  await report(page, 1, 'serious');
  await page.evaluate((selector) => {
    const observer = new MutationObserver(() => {
      const canvas = document.querySelector(selector);
      // The host mounts its detached 1px canvas before the first viewport fit.
      if (!canvas || canvas.width <= 1) return;
      window.phone.firstWidth = canvas.width;
      observer.disconnect();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['width'],
    });
  }, surface);
  await play.tap();
  await button(page, 'From start').tap();
  const running = button(page, 'Pause');
  await running.waitFor();
  assert.equal(await page.evaluate(() => window.phone.firstWidth), 546);
  await replace(page);
  const canvas = page.locator(surface);
  assert.equal(await canvas.evaluate((node) => node.width), 546);
  await button(page, 'Back to the violence').tap();
  await running.waitFor();
  await report(page, 2, 'critical');
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.width === 390,
    surface,
  );
  assert.equal(await canvas.evaluate((node) => node.clientWidth), 390);
  assert.deepEqual(
    await page.evaluate(() =>
      window.phone.calls.filter((key) => key.startsWith('FuryThermal.')),
    ),
    ['FuryThermal.addListener', 'FuryThermal.start'],
  );
}
