import { expect, test, type Page } from '@playwright/test';
import type { FuryState } from '../../../src/sim/types/types';
import { furyState, prepare, startRun } from '../fury-fixtures';

interface Voice {
  plan: { sound: string; bus: string };
  source: AudioBufferSourceNode;
  gain: GainNode;
  startS: number;
  life: 'live' | 'done';
}

interface Studio {
  sounds: { buffer(id: string): AudioBuffer | null };
  playback: {
    applier: { voices: Map<string, Voice> };
    mixer: {
      output: GainNode;
      latencyS: number;
      buses: { sfx: GainNode; ui: GainNode };
    };
  };
}

interface Take {
  name: string;
  phase: string;
  loop: boolean;
  rate: number;
  start: number;
  zero: number | null;
  stop: number | null;
  ended: number | null;
  peak: number;
}

// The fixture cuts the loudspeakers. Listen after the limiter and keep the
// native ended receipts even when the planner has already forgotten a key.
function listen(page: Page) {
  return page.evaluateHandle(() => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const audio: Studio = Reflect.get(devices, 'audio');
    const { mixer, applier } = audio.playback;
    const { output, buses } = mixer;
    // Attaching the analysers can pull a previously idle graph for the first time.
    const cold = [buses.sfx.gain.value, buses.ui.gain.value];
    if (cold.some((level) => level !== 0))
      throw new Error(
        'Initial effects gains (SFX, UI) ' + JSON.stringify(cold),
      );
    const context = output.context;
    const listener = context.createAnalyser();
    const muted = context.createAnalyser();
    output.connect(listener);
    buses.sfx.connect(muted);
    buses.ui.connect(muted);
    const samples = new Float32Array(listener.fftSize);
    const span = samples.length / context.sampleRate + mixer.latencyS;
    const seen = new WeakSet<AudioBufferSourceNode>();
    const takes: Take[] = [];
    let alone = 0;
    function watch({ plan, source, gain, startS }: Voice, phase: string) {
      if (seen.has(source) || plan.bus !== 'music') return;
      seen.add(source);
      if (!source.buffer || source.buffer !== audio.sounds.buffer(plan.sound))
        throw new Error('Unrecognised recording ' + plan.sound);
      const take: Take = {
        name: plan.sound,
        phase,
        loop: source.loop,
        rate: source.playbackRate.value,
        start: startS,
        zero: null,
        stop: null,
        ended: null,
        peak: 0,
      };
      takes.push(take);
      source.addEventListener('ended', () => {
        alone = context.currentTime;
        take.ended = alone;
      });
      const stop = source.stop.bind(source);
      source.stop = (when = 0) => {
        take.stop = when;
        stop(when);
      };
      const ramp = gain.gain.linearRampToValueAtTime.bind(gain.gain);
      gain.gain.linearRampToValueAtTime = (value, end) => {
        if (value === 0 && end > context.currentTime) take.zero ??= end;
        return ramp(value, end);
      };
    }
    function read(phase: string) {
      muted.getFloatTimeDomainData(samples);
      const sfx = buses.sfx.gain.value;
      const ui = buses.ui.gain.value;
      const sample = samples.find((v) => v !== 0);
      if (sfx !== 0 || ui !== 0 || sample !== undefined)
        throw new Error(JSON.stringify({ phase, sfx, ui, sample }));
      for (const voice of applier.voices.values())
        if (voice.life === 'live') watch(voice, phase);
      const now = context.currentTime;
      const running = takes.filter((v) => v.ended === null);
      if (running.filter((v) => v.loop && v.stop === null).length > 1)
        throw new Error('Duplicate loops ' + JSON.stringify(takes));
      const live = running.filter((v) => v.start <= now);
      const [v] = live;
      if (!v || live.length !== 1 || v.peak > 0.001) return;
      // Throw away the analyser window containing the previous release.
      if (now < Math.max(v.start, alone) + span) return;
      listener.getFloatTimeDomainData(samples);
      for (const sample of samples) v.peak = Math.max(v.peak, Math.abs(sample));
    }
    function stop() {
      buses.ui.disconnect(muted);
      buses.sfx.disconnect(muted);
      output.disconnect(listener);
    }
    return { read, takes, stop };
  });
}

type Monitor = Awaited<ReturnType<typeof listen>>;

// A held replay never follows the device clock. Keep observing the live run
// across the DOM click. A slow frame may owe both independent legs a press.
function follow(monitor: Monitor) {
  return monitor.evaluate(async (desk) => {
    const game = window.__kiln;
    if (!game) throw new Error('No live game');
    let next = 0;
    let right = false;
    for (;;) {
      await new Promise<number>((frame) => requestAnimationFrame(frame));
      const s = game.state() as FuryState;
      desk.read(s.phase);
      if (s.phase === 'dead' || game.run.status.get().kind === 'failed')
        throw new Error('Could not reach Candy ' + JSON.stringify(desk.takes));
      if (s.stop === 1) {
        const heard = desk.takes.some(
          (v) => v.name === 'candy' && v.ended === null && v.peak > 0.001,
        );
        if (heard || s.phase === 'wave') return desk.takes;
        continue;
      }
      if (s.phase !== 'wave' && s.phase !== 'boss') {
        next = s.step;
        continue;
      }
      // Eight ticks between legs leaves sixteen per side. A dropped
      // display frame can pay at most one press for each leg.
      next = Math.max(next, s.step - 8);
      while (next <= s.step) {
        game.press(right ? 'R' : 'L');
        right = !right;
        next += 8;
      }
    }
  });
}

async function choose(page: Page, monitor: Monitor, delayed: boolean) {
  const first = await monitor.evaluate(async (desk, wait) => {
    const game = window.__kiln;
    if (!game) throw new Error('No live game');
    for (;;) {
      await new Promise<number>((frame) => requestAnimationFrame(frame));
      const s = game.state() as FuryState;
      if (s.phase !== 'pick') continue;
      const victory = desk.takes.find((v) => v.name === 'win');
      if (!victory || victory.loop) throw new Error(JSON.stringify(desk.takes));
      if (!wait || victory.ended !== null) return s.offer[0];
    }
  }, delayed);
  const tray = page.getByRole('region', { name: 'Choose a perk' });
  await tray.locator('button.fury-perk').first().click();
  return first;
}

function checkTakes(takes: Take[]) {
  const trace = JSON.stringify(takes);
  const songs = takes.slice(takes.findIndex((v) => v.name === 'boss-act1'));
  const order = songs
    .map((v) => v.name)
    .filter((id, i, all) => id !== all[i - 1]);
  expect(order, trace).toEqual(['boss-act1', 'win', 'candy']);
  const boss = songs.filter((v) => v.name === 'boss-act1');
  expect(
    boss.some((v) => v.peak > 0.001),
    trace,
  ).toBe(true);
  for (const take of boss) {
    expect(['lull', 'boss'], trace).toContain(take.phase);
    if (take.stop !== null && take.stop <= take.start) continue;
    expect(take.ended, trace).toBeGreaterThan(take.start);
    expect(take.zero, trace).toBeGreaterThan(take.start);
    expect(take.stop, trace).toBeGreaterThanOrEqual(take.zero ?? take.start);
  }
  const victory = takes.filter((v) => v.name === 'win');
  expect(victory, trace).toHaveLength(1);
  expect(victory[0], trace).toMatchObject({
    loop: false,
    phase: 'clear',
    rate: 1,
    stop: null,
    ended: expect.any(Number),
  });
  expect(victory[0]?.peak, trace).toBeGreaterThan(0.001);
  const active = takes.filter((v) => v.ended === null);
  expect(active, trace).toMatchObject([
    { name: 'candy', loop: true, rate: 1, stop: null },
  ]);
  expect(active[0]?.peak, trace).toBeGreaterThan(0.001);
}

for (const delayed of [false, true]) {
  const choice = delayed ? 'after the victory recording ends' : 'on opening';
  test(`a music-only boss win fades the fight, pays once and reaches audible Candy when choosing ${choice}`, async ({
    page,
    context,
  }) => {
    // Allow a complete real-time fight and two cold loads on a slow worker.
    test.setTimeout(180_000);
    await prepare(context, {
      save: { tutorialDone: true, effects: false, music: true },
      boot: { seed: 11 },
    });
    await page.goto('/');
    await startRun(page);
    const monitor = await listen(page);
    try {
      const [takes, first] = await Promise.all([
        follow(monitor),
        choose(page, monitor, delayed),
      ]);
      expect((await furyState(page)).perks).toContain(first);
      checkTakes(takes);
    } finally {
      await monitor.evaluate((desk) => desk.stop());
      await monitor.dispose();
    }
  });
}
