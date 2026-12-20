import assert from 'node:assert/strict';
import test from 'node:test';
import {
  metronomeBot,
  metronomeSim,
  metronomeTaps,
  playSim,
} from '../../testkit/src/index.ts';
import { game, play, rig, settled, type Tap } from './support/rig.ts';

const OPTIONS = { seed: 7, level: 2 } as const;

/** The metronome's perfect run on a host whose display draws at `hz`: its log, UI, status and screen at tick 480. */
async function perfectAt(hz: number) {
  const r = rig();
  const run = r.host.start(game(), OPTIONS);
  assert.deepEqual(await settled(run), { kind: 'running' });
  const zero = r.platform.frames.ms;
  const taps: Tap[] = metronomeTaps(OPTIONS).map(([atS, lane]) => [
    zero + atS * 1000,
    lane,
  ]);
  play(r.platform, hz, zero + 4000, taps);
  return {
    log: run.log(),
    ui: run.ui.get(),
    status: run.status.get(),
    screen: run.screen.get(),
  };
}

void test('the metronome played live at 20, 60 and 144 Hz display cadence logs the same inputs, checks and hashes as its bot run, and ends on the result screen', async () => {
  const bot = playSim(metronomeSim, {
    options: OPTIONS,
    bot: metronomeBot,
    until: (s) => s.endedAt !== null,
    maxTicks: 1000,
  });
  for (const hz of [20, 60, 144]) {
    const live = await perfectAt(hz);
    assert.deepEqual(live.log, bot.log, `log at ${hz} Hz`);
    assert.deepEqual(
      [live.ui, live.status, live.screen],
      [{ hits: 8, misses: 0, left: 0 }, { kind: 'ended' }, 'result'],
      `ui, status and screen at ${hz} Hz`,
    );
  }
  assert.equal(bot.log.end, 480);
});

void test('a covered result keeps the clock and uploads alive without redrawing until another presenter or Again needs the stage', async (t) => {
  const { platform, render, host, context } = rig();
  t.after(() => host.dispose());
  let report = false;
  let foreground = false;
  let calls = 0;
  const run = host.start(
    game([], {
      clock: 'audio',
      scene: () => [
        {
          name: 'world',
          frame() {
            calls++;
            return report ? 'covered' : undefined;
          },
          dispose() {},
        },
        {
          name: 'foreground',
          frame() {
            return foreground ? undefined : 'covered';
          },
          dispose() {},
        },
      ],
    }),
    OPTIONS,
  );
  await settled(run);
  context.gesture(() => platform.input.gesture('pointerdown'));
  await context.settle();
  const start = platform.frames.ms;
  play(platform, 60, start + 5500, [[start + 500, 'L']]);
  assert.equal(run.status.get().kind, 'ended');
  assert.equal(render.draws, 330);
  const inputs = run.log().inputs;
  assert.deepEqual(inputs, [[60, 'L']]);
  const receipt = run.save.get();
  report = true;
  play(platform, 60, start + 15500);
  assert.deepEqual([render.frames, calls, render.draws], [930, 930, 330]);
  assert.equal(run.log().end, 1860);
  assert.deepEqual(run.log().inputs, inputs);
  assert.equal(run.save.get(), receipt);
  assert.equal(host.audio.device.state, 'running');
  render.invalidate();
  platform.frame();
  assert.equal(render.draws, 331);
  foreground = true;
  platform.frame();
  assert.equal(render.draws, 332);
  foreground = false;
  report = false;
  context.gesture(() => run.restart(OPTIONS));
  await settled(run);
  play(platform, 60, platform.frames.ms + 1000);
  assert.deepEqual(
    [run.status.get().kind, run.log().end, render.draws],
    ['running', 120, 392],
  );
});

void test('a slow display changes resolution before the presenter and draws once on the resized surface in that very frame', async () => {
  const r = rig();
  let tier = -1;
  let drawsAtResize = -1;
  const def = game([], {
    calm: () => true,
    outcome: () => null,
    scene: () => [
      {
        name: 'surface',
        tick: () => {},
        frame: (_s, frame) => {
          tier = frame.tier;
        },
        dispose: () => {},
      },
    ],
  });
  const run = r.host.start(def, OPTIONS);
  await settled(run);
  const off = r.render.quality.subscribe(() => {
    drawsAtResize = r.render.draws;
  });
  for (let n = 0; n < 200 && drawsAtResize < 0; n++)
    r.platform.frame(r.platform.frames.ms + 50);
  off();
  assert.deepEqual(
    [r.render.quality.get(), tier, r.render.draws - drawsAtResize],
    [1, 1, 1],
  );
});

void test('a rotation after the game drew keeps that surface until the next presentation and paints the final size once on pause', async () => {
  const r = rig({ viewport: { width: 390, height: 844, dpr: 2 } });
  const seen: number[][] = [];
  let bounds = 0;
  const run = r.host.start(
    game([], {
      scene: () => [
        {
          name: 'rotation',
          layout(l) {
            bounds = l.width;
          },
          frame(_s, f) {
            seen.push([f.layout.width, r.render.view?.width ?? 0]);
          },
          dispose() {},
        },
      ],
    }),
    OPTIONS,
  );
  await settled(run);
  r.platform.frame();
  run.pause();
  const before = r.render.draws;
  const tick = run.log().end;
  r.platform.resize({ width: 804, height: 390 });
  r.platform.resize({ width: 844, height: 390 });
  assert.equal(bounds, 844);
  assert.deepEqual([r.render.view?.width, r.render.draws], [390, before]);
  r.platform.frame();
  assert.deepEqual(seen, [
    [390, 390],
    [844, 844],
  ]);
  assert.equal(r.render.draws, before + 1);
  r.platform.frame();
  assert.equal(r.render.draws, before + 1);
  assert.equal(run.log().end, tick);
  run.dispose();
});

void test('a covered stage ticks without buying higher resolution and repaints once when revealed on pause', async (t) => {
  const { host, render, platform } = rig();
  t.after(() => host.dispose());
  let hidden = false;
  const run = host.start(
    game([], {
      calm: () => true,
      outcome: () => null,
      scene: () => [
        {
          name: 'world',
          frame: () => (hidden ? 'covered' : undefined),
          dispose() {},
        },
      ],
    }),
    OPTIONS,
  );
  await settled(run);
  for (let n = 0; n < 400; n++) platform.frame(platform.frames.ms + 50);
  assert.equal(render.quality.get(), 3);
  hidden = true;
  const start = render.draws;
  const tick = run.log().end;
  play(platform, 90, platform.frames.ms + 30000);
  assert.deepEqual(
    [render.draws, run.log().end - tick, render.quality.get()],
    [start, 3600, 3],
  );
  run.pause();
  hidden = false;
  platform.frame();
  assert.equal(render.draws, start + 1);
  play(platform, 90, platform.frames.ms + 16000);
  assert.deepEqual(
    [render.draws, run.log().end - tick, render.quality.get()],
    [start + 1, 3600, 3],
  );
});
