import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { createFury } from '../../src/sim/sim';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { directCombat } from '../../src/view/director';
import { Acts } from '../../src/view/gear/acts';
import { laneDepth, laneRise } from '../../src/view/players/runway';
import { marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { announcerStage } from '../support/announcer';
import { isPaintedSprite, theatre } from '../support/theatre';

async function stage(t: TestContext, side: Side, width = 390, height = 844) {
  const resume = createFury({ seed: 11 }).checkpoint;
  resume.stop = 3;
  resume.perks.push('piano', 'aftershock');
  const s = createFury({ seed: 11, resume });
  s.phase = 'wave';
  s.tally.combo = 19;
  marchingSheep(s, 0.15, side === 1 ? -1 : 1);
  marchingSheep(s, 1.3, side);
  const events = playButtons(s, side === 1 ? 'L' : 'R');
  const piano = events.find((e) => e.type === 'piano');
  if (!piano) assert.fail('The twentieth hit did not trigger a lesson');
  assert.equal(piano.side, side);
  const blast = events[events.indexOf(piano) + 1];
  if (blast?.type !== 'blast') assert.fail('Missing immediate upright impact');
  const rule = FURY_CUES.on.piano;
  if (!rule) assert.fail('Missing recorded piano cue');
  const plan = () =>
    planCue(
      rule,
      piano,
      s,
      { cue: 'piano', key: 'lesson', whenS: s.time },
      stream(11, 'lesson', s.step),
    );
  const { show, cues } = announcerStage();
  show.art.dispose();
  show.art = theatre(t, 387, 449);
  await show.art.prepareActors(['piano']);
  show.stage.layout = standsLayout(width, height);
  const layer = new Litter().view;
  show.extras = new Acts(layer);
  t.after(() => {
    show.extras.clear();
    layer.destroy();
  });
  const play = () => directCombat(show, s, blast, events);
  return { s, blast, plan, show, cues, layer, play };
}

async function playLesson(t: TestContext, side: Side, w: number, h: number) {
  const { s, show, blast, plan, cues, layer, play } = await stage(
    t,
    side,
    w,
    h,
  );
  const cue = plan();
  assert.equal(cue?.sound, 'piano');
  assert.equal(cue?.whenS, s.time);
  play();
  const box = layer.getChildByLabel('Piano Lessons');
  if (!box) assert.fail('Missing upright at contact');
  const depth = laneDepth(show.stage.layout.span, Math.abs(blast.x));
  assert.equal(box.x, blast.x - side * depth);
  assert.ok(Math.abs(box.y + laneRise(depth)) < 0.001);
  assert.deepEqual(cues, []);
  const foot = box.getChildByLabel('pedals');
  const board = box.getChildByLabel('soundboard');
  const keyboard = box.getChildByLabel('keyboard');
  assert.ok(
    isPaintedSprite(foot) &&
      isPaintedSprite(board) &&
      isPaintedSprite(keyboard),
  );
  assert.equal(foot.texture.source, show.art.actor('piano').source);
  assert.equal(foot.scale.y, 1);
  assert.equal(keyboard.y, -180);
  assert.equal(board.y, -258);
  show.extras.update(0.057);
  assert.ok(foot.scale.y < 0.5);
  assert.ok(Math.abs(keyboard.y + 180 * foot.scale.y) < 0.001);
  show.extras.update(0.14);
  const lidTurn = board.rotation;
  assert.equal(
    box.children.filter((c) => c.label === 'flying ivory' && c.visible).length,
    5,
  );
  assert.ok(Math.abs(box.y + laneRise(depth)) < 0.001);
  for (let i = 0; i < 120 && !cues.length; i++) {
    const echo = playButtons(s);
    for (const ev of echo)
      if (ev.type === 'blast') directCombat(show, s, ev, echo);
  }
  assert.deepEqual(cues, ['blast']);
  assert.equal(layer.children.length, 1);
  show.extras.update(0.45);
  assert.equal(layer.children.length, 0);
  return lidTurn;
}

void test('Piano Lessons crushes one upright to the left in landscape and keeps Aftershock separate', async (t) => {
  const rotation = await playLesson(t, -1, 844, 390);
  assert.ok(rotation < -0.35);
});

void test('Piano Lessons lands on the recorded downstroke to the right in portrait and keeps Aftershock separate', async (t) => {
  const rotation = await playLesson(t, 1, 390, 844);
  assert.ok(rotation > 0.35);
});

void test('Piano Lessons on the winning tick leaves the victory mix and stage clear', async (t) => {
  const { s, layer, plan, play, cues } = await stage(t, 1);
  s.phase = 'clear';
  assert.equal(plan(), null);
  play();
  assert.deepEqual(cues, []);
  assert.equal(layer.children.length, 0);
});

void test('ending a show in the middle of the piano crash retires the keys without discarding the shared instrument', async (t) => {
  const { show, play, layer } = await stage(t, -1, 320, 568);
  const texture = show.art.actor('piano');
  play();
  show.extras.update(0.11);
  const instrument = layer.getChildByLabel('Piano Lessons');
  if (!instrument) assert.fail('Missing collapsing piano');
  const chips = instrument.children.filter((c) => c.label === 'flying ivory');
  assert.equal(chips.length, 5);
  assert.equal(chips.filter((c) => c.visible).length, 5);
  show.extras.clear();
  assert.equal(layer.children.length, 0);
  assert.equal(instrument.destroyed, true);
  assert.equal(chips.filter((c) => c.destroyed).length, 5);
  assert.equal(texture.destroyed, false);
  assert.equal(show.art.actor('piano'), texture);
});
