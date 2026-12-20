import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const RECORDER = readFileSync(
  new URL('./collector.mjs', import.meta.url),
  'utf8',
);
const THROTTLE = { fast: [60, 20], slow: [150, 5] };

async function network(page, { net, cpu }) {
  if (net === 'local' && cpu === 1) return;
  const cdp = await page.context().newCDPSession(page);
  if (cpu !== 1)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net === 'local') return;
  const [latency, down] = THROTTLE[net];
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency,
    downloadThroughput: down * 125000,
    uploadThroughput: 2 * 125000,
  });
}

function recordScript(config) {
  const args = JSON.stringify(config);
  return (
    'globalThis.__profilePlan=' + args + ';\n(()=>{' + RECORDER + '\n})();'
  );
}

function restoreSave(config) {
  globalThis.localStorage.removeItem('kiln:boot');
  if (config.save) globalThis.localStorage.setItem(config.key, config.save);
  else globalThis.localStorage.removeItem(config.key);
}

function markClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const monitor = globalThis.__furyBench;
  if (button.closest('.fury-start')) monitor.mark('start');
  if (button.textContent.includes('Again')) monitor.mark('again');
  if (button.textContent.includes('Back to the violence'))
    monitor.mark('resume');
}

function startWatch(restore, click) {
  const config = globalThis.__profilePlan;
  // Only the HTTP cache carries over from the cold member of a pair.
  if (
    globalThis.top !== globalThis ||
    !location.origin.startsWith('http://127.0.0.1:')
  )
    return;
  restore(config);
  const monitor = globalThis.__furyBench;
  const observe = new MutationObserver(() => {
    const title = document.querySelector(config.titleAction);
    if (title && !title.disabled) {
      monitor.mark('title');
      observe.disconnect();
    }
  });
  observe.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['disabled'],
  });
  document.addEventListener('click', click, true);
}

/** Press the first available action before an animated title has finished moving. */
async function press(page, control, touch) {
  const box = await control.boundingBox();
  if (!box) throw new Error('Missing control at launch');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

// Playwright request routing disables HTTP caching. Exercise only in a fresh
// context that owns no performance samples, including any primed warm starts.
const TORSO = /\/art\/sprites\/torso\.webp(?:\?|$)/;

async function kept(page, label) {
  const [expected, observed] = await page.evaluate((name) => {
    if (name) globalThis.__furyBench.mark(name);
    const { key, options } = globalThis.__profilePlan;
    const save = JSON.parse(globalThis.localStorage.getItem(key));
    return [options.resume, save?.data?.run];
  }, label);
  return isDeepStrictEqual(expected, observed);
}

async function cancelFresh(page, recovery) {
  await page.getByRole('button', { name: 'New run' }).click();
  await page.getByRole('button', { name: 'From start' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Back' }).click();
  await page.locator('.fury-controls').waitFor({ state: 'detached' });
  recovery.kept = await kept(page, 'cancelled');
}

async function blockPicture(page, recovery) {
  await page.route(TORSO, (route) => {
    recovery.blocked++;
    return route.fulfill({ status: 404 });
  });
}

async function retryPicture(page, recovery) {
  await page.getByRole('alert').waitFor();
  await page.unroute(TORSO);
  recovery.kept = await kept(page, 'retry');
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.waitForFunction(
    () => globalThis.__furyBench.marks.control0Presented,
  );
}

async function enterPlayer(page, { touch }, url, params, recovery) {
  if (recovery?.kind === 'retry') await blockPicture(page, recovery);
  await page.goto(url, { waitUntil: 'commit' });
  if (recovery?.kind === 'cancel') await cancelFresh(page, recovery);
  const outcome = await enter(page, touch, params);
  if (!recovery) return outcome;
  if (outcome === 'failed' && recovery.kind === 'retry')
    await retryPicture(page, recovery);
  else if (outcome !== 'ready') return outcome;
  recovery.restored = await kept(page);
  return 'ready';
}

async function chooseFirstTicket(page) {
  const opening = await page.waitForFunction(() =>
    document.querySelector('.fury-start-gate[open]')
      ? 'gate'
      : globalThis.__furyBench.marks.play ||
          document.querySelector('.fury-controls[open]')
        ? 'direct'
        : null,
  );
  if ((await opening.jsonValue()) === 'gate')
    await page.getByRole('button', { name: 'From start' }).click();
}

async function chooseTicket(page, touch, { titleAction, freeLevel }) {
  const title = page.locator(titleAction);
  if (!freeLevel) {
    await press(page, title, touch);
    return chooseFirstTicket(page);
  }
  const free = { name: 'Free Play', exact: true };
  await press(page, title.and(page.getByRole('button', free)), touch);
  const launch = page.getByRole('dialog', free).getByRole('button', {
    name: 'Play level ' + freeLevel,
    exact: true,
  });
  if (touch) await launch.tap();
  else await launch.click();
}

async function enter(page, touch, params) {
  await chooseTicket(page, touch, params);
  const guide = await page.waitForFunction(() => {
    if (globalThis.__furyBench.marks.play) return 'playing';
    if (document.querySelector('.fury-controls[open]')) return 'guide';
    return null;
  });
  if ((await guide.jsonValue()) === 'guide')
    await page.locator('.fury-controls .fury-play').click();
  const result = await page.waitForFunction(() => {
    const { marks } = globalThis.__furyBench;
    if (marks.failed) return 'failed';
    if (marks.control0Presented) return 'ready';
    return null;
  });
  return result.jsonValue();
}

async function liveCheck(page, options) {
  const left = async () => {
    if (!options.touch) return page.keyboard.press('ArrowLeft');
    const box = await page.locator('.fury-arena canvas').boundingBox();
    if (!box) throw new Error('Arena is not visible');
    return page.touchscreen.tap(
      box.x + box.width * 0.23,
      box.y + box.height * 0.48,
    );
  };
  await left();
  await page.waitForFunction(() => globalThis.__furyBench.marks.kickPresented);
  await page.waitForFunction(() => globalThis.__furyBench.marks.reachable);
  await left();
  await page.waitForFunction(() => globalThis.__furyBench.marks.hitPresented);
}

async function play(page, scenario, options) {
  if (!scenario.replay) await liveCheck(page, options);
  if (scenario.name === 'death-stop08') {
    await page.getByRole('button', { name: /Again/ }).click();
    await page.waitForFunction(
      () => globalThis.__furyBench.marks.control1Presented,
    );
    return;
  }
  const through = Math.min(options.ticks, scenario.end);
  await page.waitForFunction(
    ({ tick, firstTen }) => {
      const { tickNo, marks } = globalThis.__furyBench;
      return tickNo >= tick && (!firstTen || marks.end || marks.tenSeconds);
    },
    { tick: through, firstTen: through >= scenario.hz * 10 },
  );
  if (scenario.replay) return;
  await page.locator('.fury-pause').click();
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await resume.waitFor();
  const paused = await page.evaluate(() => globalThis.__furyBench.tickNo);
  await resume.click();
  // A high-refresh display can present a resumed pose before the next sim tick.
  await page.waitForFunction((tick) => {
    const { marks, tickNo } = globalThis.__furyBench;
    return marks.resumePresented && tickNo > tick;
  }, paused);
  return paused;
}

function collectProfile() {
  const data = globalThis.__furyBench?.collect();
  if (!data) return;
  const canvas = document.querySelector('.fury-arena canvas');
  data.screen = [
    innerWidth,
    innerHeight,
    devicePixelRatio,
    canvas?.width,
    canvas?.height,
  ];
  data.graphics = null;
  const gl = canvas?.getContext('webgl2');
  if (!gl || gl.isContextLost()) return data;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  data.graphics = {
    renderer: gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    vendor: gl.getParameter(info?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
    resolution: [gl.drawingBufferWidth, gl.drawingBufferHeight],
  };
  return data;
}

/** Measure one navigation in the supplied browser cache. Each run gets a fresh page and its own audio graph. */
export async function recordProfile(context, server, scenario, options) {
  const page = await context.newPage();
  const faults = [];
  let beforeResume;
  const recovery = options.interruption
    ? { kind: options.interruption, blocked: 0 }
    : undefined;
  page.setDefaultTimeout(options.timeoutMs);
  page.on('pageerror', (error) => faults.push(error.message));
  const params = {
    ...scenario,
    titleAction: scenario.freeLevel
      ? '.fury-start .fury-free'
      : '.fury-start .fury-play',
    frames: Math.max(3000, options.ticks * 2),
    capture: true,
  };
  try {
    await network(page, options);
    await page.addInitScript({
      content:
        recordScript(params) +
        '\n(' +
        startWatch.toString() +
        ')(' +
        restoreSave.toString() +
        ',' +
        markClick.toString() +
        ');',
    });
    if (
      (await enterPlayer(page, options, server.url, params, recovery)) ===
      'ready'
    )
      beforeResume = await play(page, scenario, options);
  } catch (error) {
    faults.push(String(error).slice(0, 700));
  }
  try {
    const data = await page.evaluate(collectProfile);
    if (!data) throw new Error('Missing benchmark collector');
    return {
      ...data,
      beforeResume,
      recovery,
      faults,
      agent: await page.evaluate(() => navigator.userAgent),
    };
  } finally {
    await page.close();
  }
}
