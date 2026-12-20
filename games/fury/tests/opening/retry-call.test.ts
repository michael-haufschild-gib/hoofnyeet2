import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createPose } from '../../../../packages/rig/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState, FuryEvent } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { Banner } from '../../src/view/banner';
import { billWave } from '../../src/view/controls/billing';
import { directCombat } from '../../src/view/director';
import { Popups } from '../../src/view/popups';
import { PonyMoves } from '../../src/view/pony/moves';
import type { Show } from '../../src/view/show';
import { announceLevel, directShow } from '../../src/view/showrunner';
import { Stunts } from '../../src/view/stunts';
import { marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { compiledPony } from '../rigs/compiled-pony';
import { announcerStage } from '../support/announcer';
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

void test('three pitched hoof stamps lead the bell at GO and an older Continue has no count to play', () => {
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
  const resumed = createFury({
    seed: s.seed,
    resume: { ...s.checkpoint, pending: 141 },
  });
  assert.deepEqual(
    FURY_CUES.ahead?.(resumed, 0, 4)?.map(({ cue, atS }) => [
      cue,
      Math.round(atS / STEP),
    ]),
    [
      ['hoof-one', 21],
      ['last-bell', 141],
    ],
  );
  const sounds = levelSounds(s);
  assert.deepEqual(
    rules.filter(
      ({ sound }) => typeof sound !== 'string' || !sounds.includes(sound),
    ),
    [],
  );
});

function ringside(t: TestContext) {
  letteringCanvas(t);
  const { show, cues } = announcerStage();
  const layout = standsLayout(320, 568);
  const labels = new Litter().view;
  show.stage.layout = layout;
  show.stunts = new Stunts(show.art.common('sprites/straightLeg'));
  show.banner = new Banner();
  show.popups = new Popups(labels);
  t.after(() => {
    labels.destroy({ children: true });
    show.stunts.clear();
    show.banner.view.destroy({ children: true });
  });
  function call(s: FuryState, events: FuryEvent[]) {
    for (const e of events) {
      if (e.type === 'kill' || e.type === 'blast') directCombat(show, s, e);
      if (e.type === 'proc' || e.type === 'trick' || e.type === 'combo')
        directShow(show, s, e);
    }
    show.banner.update(s, layout, STEP);
    show.popups.update(STEP, layout, show.banner.room(s));
    return posterLines(show.banner.view.children).map((line) =>
      line.text.replaceAll('\n', ' '),
    );
  }
  return { cues, call, labels };
}

void test('two kills from spikes with idle hands pay the full purse and leave the headline to the player', (t) => {
  const { call, cues, labels } = ringside(t);
  const s = createFury({ seed: 11, perks: ['spikes'] });
  s.phase = 'wave';
  s.stop = s.checkpoint.stop = 33;
  s.tally.hits = s.checkpoint.tally.hits = 1282;
  for (const at of [-1, 0.12, 0.31]) marchingSheep(s, at, 1);
  marchingSheep(s, 2.1, -1);
  const events = playButtons(s);
  const heading = call(s, events);
  assert.equal(s.tally.hits, s.checkpoint.tally.hits);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.tally.score, 250);
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => [e.cause, e.chain]),
    [
      ['blast', 1],
      ['blast', 2],
    ],
  );
  assert.deepEqual(
    posterLines(labels.children).map((line) => line.text),
    ['BOOM', '+250', 'OUCH FOR THEM'],
  );
  assert.deepEqual(cues, ['blast', 'kill-squish', 'kill-splat', 'proc-spikes']);
  assert.deepEqual(heading, []);
});

void test('a real kick under GO leaves the opposite crew free to bowl two sheep without queuing a false double', (t) => {
  const { call } = ringside(t);
  for (const id of ['sheepish', 'beans'] as const) {
    const s = retryLevel();
    for (let i = 0; i < 426; i++) stepOnce(s);
    s.gadgets.push({ id, level: 2, next: 0 });
    marchingSheep(s, s.time + STEP, -1);
    for (const at of [1.04, 1.28]) marchingSheep(s, s.time + at, 1);
    const chain = [];
    let heading: string[] = [];
    for (let i = 0; i < 60; i++) {
      const ev = i === 0 ? playButtons(s, 'L') : playButtons(s);
      for (const e of ev)
        if (e.type === 'kill' && e.chain === 2) chain.push(e.cause);
      heading = call(s, ev);
      if (s.step < 486) assert.deepEqual(heading, ['GO!']);
    }
    assert.equal(s.tally.hits, 1);
    assert.equal(s.tally.score, 880);
    assert.deepEqual(chain, [id === 'beans' ? 'gas' : 'gadget']);
    assert.deepEqual(heading, [], id);
  }
});

void test('Hoofnado beats its own triple to the bill and yields to an earned tenth kick half a second later', (t) => {
  const { call, cues } = ringside(t);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.tally.hits = s.tally.combo = 8;
  s.tape.push(-1, -1, 1);
  marchingSheep(s, 3, -1);
  for (const at of [STEP, 0.51, 0.81, 1.12]) marchingSheep(s, at, 1);
  const events = playButtons(s, 'R');
  const heading = call(s, events);
  assert.equal(s.tally.tricks, 1);
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => e.chain),
    [1, 1, 2, 3],
  );
  assert.deepEqual(
    cues.filter((cue) => cue.startsWith('nado')),
    ['nado-wind', 'nado-suck'],
  );
  assert.deepEqual(heading, ['HOOFNADO', 'THE TWO-STEP OF DOOM']);
  for (let i = 1; i < 60; i++) call(s, playButtons(s));
  marchingSheep(s, s.time + STEP, -1);
  assert.deepEqual(call(s, playButtons(s, 'L')), ['HOOFICIDE', '10 COMBO']);
});

void test('a kicked line drive, a Rampage bowl and a shot returned to its thrower still earn their double', () => {
  for (const cause of ['drive', 'rampage', 'return']) {
    const { show, cards } = announcerStage();
    const s = createFury({ seed: 11 });
    s.phase = 'wave';
    const first = marchingSheep(s, STEP, 1);
    if (cause === 'return') {
      const owner = marchingSheep(s, 1.5, 1);
      owner.kind = 'thrower';
      first.kind = 'shot';
      first.actor = 'panicEgg';
      first.owner = owner.uid;
    } else {
      if (cause === 'rampage') s.meter.until = 20;
      for (const at of [0.51, 0.81]) marchingSheep(s, at, 1);
    }
    const events = playButtons(s, 'R');
    for (let i = 1; i < 8; i++) events.push(...playButtons(s));
    const double = events
      .filter((e) => e.type === 'kill')
      .find((e) => e.chain === 2);
    assert.equal(double?.cause, cause);
    if (!double) assert.fail('Expected a second victim');
    directCombat(show, s, double);
    assert.deepEqual(
      cards.map((c) => c.title),
      ['DOUBLE YEET'],
    );
  }
});
