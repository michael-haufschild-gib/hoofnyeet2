import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { signal } from '../../../packages/core/src/index.ts';
import { defaultFurySave } from '../../../games/fury/src/save/save.ts';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import { demolitionCall } from '../../../games/fury/src/sim/demolition.ts';
import { STEP } from '../../../games/fury/src/sim/tuning.ts';
import { awardWindow } from '../../../games/fury/src/sim/types/lessons.ts';
import { createFurySpectator } from '../../../games/fury/src/ui/start/spectator.ts';
import { optionsFor, planRun } from '../../../games/fury/src/ui/selection.ts';
import { followFuryActivity } from '../../../games/fury/src/launch.ts';
import { SteamCampaign } from '../../../apps/desktop/main/campaign.mjs';
import { storeFixture } from '../../../apps/desktop/tests/steam-service.mjs';

function visit(level) {
  const save = defaultFurySave();
  const plan = planRun({ freeLevel: level }, save, 11);
  const state = furySim.create(optionsFor(plan, save), []);
  const status = signal({ kind: 'booting' });
  const ui = signal(null);
  const choose = createFurySpectator();
  const events = [];
  const actions = [];
  function show() {
    const { phase, offer } = state;
    ui.set({
      state,
      phase,
      offer,
      coins: state.tally.coins,
      verdict: awardWindow(state),
      yard: demolitionCall(state),
    });
  }
  function advance(drive) {
    actions.length = 0;
    events.length = 0;
    if (drive) choose(state, actions);
    furySim.step(state, actions, events);
    // Pump.outcomes publishes end before the last frame's UI snapshot.
    if (state.phase === 'dead') status.set({ kind: 'ended' });
    show();
  }
  function until(phase, drive = true) {
    const deadline = state.step + 180 / STEP;
    while (
      state.phase !== phase &&
      state.phase !== 'dead' &&
      state.step < deadline
    )
      advance(drive);
    assert.equal(state.phase, phase);
  }
  show();
  return { ui, status, until };
}

void test('the activity feed follows a whole fight, holds during travel and reports the bonus under the level the player cleared', () => {
  const host = visit(15);
  const calls = [];
  const off = followFuryActivity(host, false, (page, number) =>
    calls.push([page, number]),
  );
  assert.deepEqual(calls, []);
  host.status.set({ kind: 'running' });
  host.until('travel');
  host.status.set({ kind: 'paused', reasons: ['loading'] });
  host.until('demolition');
  assert.deepEqual(calls, [
    ['play', 15],
    ['boss', 15],
    ['results', 15],
  ]);
  host.status.set({ kind: 'running' });
  host.status.set({ kind: 'paused', reasons: ['loading', 'user'] });
  assert.deepEqual(calls.at(-1), ['pause', 15]);
  host.status.set({ kind: 'paused', reasons: ['user'] });
  host.status.set({ kind: 'running' });
  host.until('intro');
  host.until('dead', false);
  off();
  host.status.set({ kind: 'paused', reasons: ['user'] });
  assert.deepEqual(calls, [
    ['play', 15],
    ['boss', 15],
    ['results', 15],
    ['smash', 15],
    ['pause', 15],
    ['smash', 15],
    ['play', 16],
    ['results', 16],
  ]);
});

void test('each presence key resolves in English and a spectator never claims to be fighting the boss', async () => {
  const f = storeFixture();
  const scene = new SteamCampaign(f.sdk, () => true, f.warn);
  const host = visit(37);
  const seen = new Set();
  const filename = new URL(
    '../../../apps/desktop/steam-presence.txt',
    import.meta.url,
  );
  const tokens = await readFile(filename, 'utf8');
  assert.match(tokens, /^"lang"\s*\{\s*"english"\s*\{\s*"tokens"\s*\{/);
  const pairs = [...tokens.matchAll(/"(#Fury_\w+)"\s+"([^"]+)"/g)];
  const entries = new Map(pairs.map(([, key, value]) => [key, value]));
  assert.equal(entries.size, 7);
  assert.equal(pairs.length, 7);
  scene.publish();
  host.status.set({ kind: 'running' });
  const off = followFuryActivity(host, true, (page, level) =>
    scene.activity(page, level),
  );
  host.until('boss');
  host.until('travel');
  off();
  assert.deepEqual(f.events('presence'), [
    ['presence', 'level', null],
    ['presence', 'steam_display', '#Fury_Title'],
    ['presence', 'level', '37'],
    ['presence', 'steam_display', '#Fury_Watch'],
  ]);
  for (const page of ['play', 'boss', 'smash', 'pause', 'results'])
    scene.activity(page, 200);
  scene.close();
  let level;
  for (const [, key, value] of f.events('presence')) {
    if (key === 'level') {
      level = value;
      continue;
    }
    assert.equal(key, 'steam_display');
    const display = entries.get(value);
    assert.equal(typeof display, 'string');
    seen.add(value);
    if (level === null) assert.equal(display, 'Picking a fight');
    else assert.match(display, /%level%/);
    assert.doesNotMatch(display.replace('%level%', level), /[%#{}]/);
  }
  assert.deepEqual(seen, new Set(entries.keys()));
  assert.equal(f.events('clear').length, 1);
});
