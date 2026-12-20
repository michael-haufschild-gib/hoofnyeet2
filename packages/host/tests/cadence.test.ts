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
