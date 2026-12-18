import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type FrameInfo,
  LEGACY_MAX_DT,
  legacyPresenter,
} from '../src/index.ts';
import type { MetronomeTypes } from './support/rig.ts';

void test('legacyPresenter updates its view once a frame with the ticks stepped since the last frame over hz, capped at LEGACY_MAX_DT, and disposes it', () => {
  const updates: number[] = [];
  let disposed = 0;
  const presenter = legacyPresenter<MetronomeTypes>('legacy', {
    update: (_s, dt) => updates.push(dt),
    dispose: () => {
      disposed += 1;
    },
  });
  const s = {
    seed: 1,
    level: 1,
    tick: 0,
    beat: 0,
    hits: 0,
    misses: 0,
    strays: 0,
    endedAt: null,
  };
  const f: FrameInfo = {
    tick: 0,
    preview: [],
    hz: 120,
    alpha: 0,
    simTime: 0,
    renderTime: 0,
    layout: {
      width: 1,
      height: 1,
      dpr: 1,
      safe: { top: 0, right: 0, bottom: 0, left: 0 },
    },
    tier: 0,
    paused: false,
  };
  const t = { tick: 1, hz: 120, inFrame: 0, rng: () => ({ s: 0 }) };
  for (let i = 0; i < 2; i += 1) presenter.tick?.(s, [], t);
  presenter.frame(s, f);
  presenter.frame(s, f);
  for (let i = 0; i < 30; i += 1) presenter.tick?.(s, [], t);
  presenter.frame(s, f);
  presenter.dispose();
  assert.deepEqual([updates, disposed], [[2 / 120, 0, LEGACY_MAX_DT], 1]);
});
