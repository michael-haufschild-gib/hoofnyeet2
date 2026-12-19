import assert from 'node:assert/strict';
import test from 'node:test';
import { createPose } from '../../../../packages/rig/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Banner } from '../../src/view/banner';
import { billWave } from '../../src/view/controls/billing';
import { PonyMoves } from '../../src/view/pony/moves';
import type { Show } from '../../src/view/show';
import { announceLevel } from '../../src/view/showrunner';
import { standsLayout } from '../controls/stand-fixture';
import { compiledPony } from '../rigs/compiled-pony';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';

function retryLevel() {
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop: 4, tries: 1 };
  return createFury({ seed, resume, retry: 'death' });
}

void test('Again gives the world first billing, holds each number for 120 ticks through a turn and keeps its queued rule after GO', (t) => {
  letteringCanvas(t);
  const banner = new Banner();
  const show = { banner } as Show;
  t.after(() => banner.view.destroy({ children: true }));
  const s = retryLevel();
  announceLevel(show, s, true);
  const tall = standsLayout(320, 568);
  const wide = standsLayout(568, 320);
  const desktop = standsLayout(1280, 720);
  const call = () => posterLines(banner.view.children)[0];
  const clips: [number, string][] = [];
  for (let tick = 0; tick <= 486; tick++) {
    if (tick) {
      for (const ev of stepOnce(s)) {
        if (ev.type === 'wave') billWave(show, s, ev);
      }
    }
    banner.update(s, tall, tick ? STEP : 0);
    const text = call()?.text ?? '';
    if (clips.at(-1)?.[1] !== text) clips.push([s.step, text]);
    if (tick < 66 || tick >= 486) continue;
    for (const layout of [wide, tall, desktop]) {
      banner.update(s, layout, 0);
      const word = call();
      if (!word) assert.fail('No visible retry call');
      assert.equal(word.text, text);
      assert.equal(word.alpha, 1);
      assert.equal(banner.speaking, true);
      const box = word.getBounds();
      const { sky } = layout;
      assert.ok(box.minY >= sky.top && box.maxY <= sky.bottom);
      assert.ok(box.minX >= sky.left && box.maxX <= sky.right);
    }
  }
  assert.deepEqual(clips, [
    [0, 'LEVEL 5'],
    [66, '3'],
    [186, '2'],
    [306, '1'],
    [426, 'GO!'],
    [486, 'MADNESS ×2'],
  ]);
});

void test('Buttercup keeps breathing on every number and holds her pose while a retry pauses', () => {
  const s = retryLevel();
  const rig = compiledPony();
  const moves = new PonyMoves(rig);
  const pose = createPose(rig);
  const samples: number[][] = [];
  for (let tick = 0; tick <= 426; tick++) {
    if (tick) stepOnce(s);
    moves.update(s, null);
    moves.sample(pose);
    if (tick < 66 || (tick - 66) % 60) continue;
    assert.equal(moves.stance, 'breathe');
    const held = [...pose.local];
    moves.update(s, null);
    moves.sample(pose);
    assert.deepEqual([...pose.local], held);
    samples.push(held);
  }
  assert.equal(samples.length, 7);
  for (let i = 1; i < samples.length; i++)
    assert.notDeepEqual(samples[i], samples[i - 1]);
});

void test('three pitched hoof stamps lead the bell at GO and Continue schedules no retry sounds', () => {
  const s = retryLevel();
  const next = createFury({ seed: s.seed, resume: s.checkpoint });
  const due = FURY_CUES.ahead?.(s, 0, 4) ?? [];
  assert.deepEqual(
    due.map((voice) => voice.atS),
    [0.55, 1.55, 2.55, 3.55],
  );
  const rules = due.map(({ cue }) => FURY_CUES.named[cue]);
  assert.deepEqual(
    rules.map(({ sound }) => sound),
    ['gumboot', 'gumboot', 'gumboot', 'fury-bell'],
  );
  assert.deepEqual(
    rules.slice(0, 3).map(({ rate }) => rate?.[0]),
    [0.8, 1, 1.25],
  );
  assert.deepEqual(FURY_CUES.ahead?.(s, 1.55, 2.55), [due[2]]);
  assert.deepEqual(FURY_CUES.ahead?.(next, 0, 4), []);
  const sounds = levelSounds(s);
  assert.deepEqual(
    rules.filter(
      ({ sound }) => typeof sound !== 'string' || !sounds.includes(sound),
    ),
    [],
  );
});
