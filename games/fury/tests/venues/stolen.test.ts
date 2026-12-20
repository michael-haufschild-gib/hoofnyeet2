import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { FuryAction } from '../../src/sim/def';
import type { FuryEvent } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';
import { perfectBot } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';

const WIGS = ['white wig', 'lilac wig', 'amber wig'];
const LAST_HIT = 1951;
const COMMAND = new Map<number, FuryAction>([
  [1248, 'R'],
  [1268, 'R'],
  [1288, 'P'],
  [1308, 'sDown'],
  [1316, 'sUp'],
]);

function courtroom(t: TestContext, level = 24, seed = 11) {
  letteringCanvas(t);
  const { s, host } = bossBout(level - 1, seed);
  const rig = rehearseClimax(t, s, 290);
  const start = s.step;
  const events: FuryEvent[] = [];
  rig.show.stage.layout = standsLayout(320, 568);
  function step(keys: FuryAction[], draw = true) {
    const batch = playButtons(s, ...keys);
    events.push(...batch);
    rig.dispatch(batch);
    if (draw) rig.draw();
    return batch;
  }
  function through(
    tick: number,
    style: 'steady' | 'alternate' | 'command' = 'steady',
    stride = 4,
  ) {
    while (s.step - start < tick && s.phase === 'boss') {
      const keys: FuryAction[] = [];
      const i = s.step - start + 1;
      if (style === 'alternate') {
        if (i % 9 === 0) keys.push(i % 18 ? 'L' : 'R');
      } else if (style === 'command' && i >= 1248 && i <= 1316) {
        const key = COMMAND.get(i);
        if (key) keys.push(key);
      } else perfectBot(s, (k) => keys.push(k));
      step(keys, i % stride === 0 || i === tick);
    }
    if (s.phase === 'clear') rig.draw();
  }
  return { ...rig, host, start, events, step, through };
}

void test('the Blue Bastard steals a scoreless bench once and keeps it through the last pair of live rounds', (t) => {
  const { lane, cast, show, host, sounds, cards, s, through, events, draw } =
    courtroom(t);
  through(1241);
  assert.equal(lane.getChildByLabel('stolen bench'), null);
  through(1242);
  assert.equal(cards.at(-1)?.title, 'OBJECTION!');
  assert.equal(s.enemies.filter((e) => e.owner === host.uid).length, 1);
  const desk = findPerformer(lane, 'stolen rostrum');
  const from = Math.abs(desk.x);
  through(1259);
  assert.ok(Math.abs(desk.x) < from - 10);
  assert.equal(cards.filter((c) => c.title === 'OBJECTION!').length, 1);
  assert.equal(s.phase, 'boss');
  assert.equal(host.hp, 9);
  const bench = findPerformer(lane, 'stolen bench');
  assert.equal(bench.parent, lane);
  assert.equal(bench.getChildrenByLabel('score', true).length, 0);
  assert.equal(lane.getChildByLabel('bench'), null);
  assert.equal(sounds.includes('clear'), false);
  assert.equal(
    events.some((e) => e.type === 'rank' || e.type === 'music'),
    false,
  );
  const boss = cast.headliner(host.uid);
  if (!boss) assert.fail('missing live boss');
  const wrist = findPerformer(boss, 'salute');
  const knot = findPerformer(bench, 'hijack knot');
  const swivel = findPerformer(bench, 'stolen rostrum');
  const before = swivel.rotation;
  const faces = ['red', 'queen', 'general'].map((name) =>
    findPerformer(bench, name),
  );
  const turns = faces.map((v) => findPerformer(v, 'neck').rotation);
  through(1283);
  assert.notEqual(swivel.rotation, before);
  for (const [i, face] of faces.entries())
    assert.notEqual(findPerformer(face, 'neck').rotation, turns[i]);
  through(1882);
  assert.equal(s.enemies.filter((e) => e.owner === host.uid).length, 2);
  assert.equal(host.hp, 3);
  assert.equal(lane.getChildByLabel('stolen bench'), bench);
  assert.equal(cards.filter((c) => c.title === 'OBJECTION!').length, 1);
  assert.equal(bench.zIndex < boss.zIndex, true);
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [1280, 720],
    [390, 844],
  ] as const) {
    show.stage.layout = standsLayout(w, h);
    draw();
    const grip = lane.toLocal({ x: 87, y: 8 }, wrist);
    const pin = lane.toLocal({ x: 0, y: 0 }, knot);
    assert.ok(Math.hypot(pin.x - grip.x, pin.y - grip.y) < 0.01);
    for (const name of WIGS) {
      const wig = findPerformer(bench, name);
      const at = lane.toLocal({ x: 0, y: 0 }, wig);
      const l = show.stage.layout;
      assert.ok(Math.abs(at.x) < l.span - 18);
      assert.ok(l.ground + (at.y - 24) * l.zoom >= l.board.bottom - 2);
    }
  }
});

void test('the released hands finish threads all three moving wigs before the one bell and ordinary verdict', (t) => {
  const r = courtroom(t);
  const { lane, s, through, sounds, events, host, cast, checks, cards } = r;
  through(LAST_HIT);
  assert.equal(s.phase, 'clear');
  const bench = findPerformer(lane, 'stolen bench');
  const boss = cast.headliner(host.uid);
  if (!boss) assert.fail('boss should still be held');
  const sun = findPerformer(boss, 'solar-disc');
  const wigs = WIGS.map((n) => findPerformer(bench, n));
  const caught = new Map<string, number>();
  const hurts = s.tally.hurts;
  for (let i = 1; i < 60; i++) {
    r.step([]);
    for (const wig of wigs) {
      const d = lane.toLocal({ x: 0, y: 0 }, wig);
      const f = lane.toLocal({ x: 0, y: 0 }, sun);
      if (Math.hypot(d.x - f.x, d.y - f.y) < 8 && !caught.has(wig.label))
        caught.set(wig.label, i);
    }
    assert.equal(sounds.includes('clear'), false);
    assert.equal(sounds.includes('judges'), false);
  }
  assert.deepEqual([...caught.keys()], WIGS);
  assert.equal(new Set(caught.values()).size, 3);
  assert.equal(boss.destroyed, false);
  r.step([]);
  assert.equal(boss.destroyed, true);
  assert.deepEqual([...new Set(checks)], [60]);
  assert.equal(lane.getChildByLabel('bench'), null);
  for (let i = 61; i < 150; i++) r.step([]);
  assert.equal(bench.destroyed, true);
  assert.equal(lane.getChildByLabel('bench'), null);
  for (let i = 150; i <= 236; i++) r.step([]);
  assert.equal(lane.getChildrenByLabel('bench').length, 1);
  for (const name of WIGS)
    assert.equal(lane.getChildrenByLabel(name, true).length, 1);
  for (const cue of [
    'clear',
    'boss-slam',
    'last-bell',
    'nova-boom',
    'judges',
    'gavel',
  ] as const)
    assert.equal(sounds.filter((v) => v === cue).length, 1, cue);
  assert.equal(cards.filter((c) => c.title === 'YEETED!').length, 1);
  assert.equal(cards.at(-1)?.sub, 'APPEAL DENIED');
  assert.equal(events.filter((e) => e.type === 'rank').length, 1);
  assert.equal(
    events.filter((e) => e.type === 'music' && e.track === null).length,
    1,
  );
  assert.equal(s.tally.hurts, hurts);
  assert.equal(s.tally.bosses, 1);
  assert.equal(s.phase, 'clear');
});

function confirmWin(
  t: TestContext,
  style: 'alternate' | 'command',
  tick: number,
) {
  const { lane, s, start, through, step, events, sounds } = courtroom(t);
  through(tick, style, 7);
  assert.equal(s.phase, 'clear');
  assert.equal(s.step - start, tick);
  assert.equal(lane.getChildrenByLabel('stolen bench').length, 1);
  assert.equal(s.tally.hurts, 0);
  const end = events.length;
  const score = s.tally.score;
  const coins = s.tally.coins;
  for (let i = 0; i < 150; i++)
    step(i % 12 === 0 ? ['L', 'R', 'sDown', 'sUp'] : [], (i + 1) % 10 === 0);
  assert.equal(lane.getChildByLabel('stolen bench'), null);
  assert.equal(sounds.filter((x) => x === 'clear').length, 1);
  assert.equal(s.tally.score, score);
  assert.equal(s.tally.coins, coins);
  assert.equal(
    events
      .slice(end)
      .filter(
        (e) =>
          e.type === 'special' ||
          e.type === 'hurt' ||
          e.type === 'rank' ||
          e.type === 'kill',
      ).length,
    0,
  );
  return events;
}

void test('blind alternation clears the last volley once and further mashing cannot restart an attack', (t) => {
  const events = confirmWin(t, 'alternate', 3096);
  assert.equal(events.filter((e) => e.type === 'rank').length, 1);
});
void test('a late LLRR.RR keeps the original lethal contact and pays only once on a cleared floor', (t) => {
  const events = confirmWin(t, 'command', LAST_HIT);
  assert.equal(
    events.filter(
      (e) =>
        e.type === 'special' &&
        e.stage === 'fire' &&
        e.footwork?.code === 'LLRR.RR',
    ).length,
    1,
  );
});

void test('a paused and rotated appeal drops each wig onto the next judge before the seated judges return', (t) => {
  const r = courtroom(t);
  r.through(LAST_HIT);
  for (let i = 0; i < 48; i++) r.step([]);
  const { lane, show } = r;
  const centre = findPerformer(lane, 'solar-disc');
  const crown = findPerformer(lane, 'lilac wig');
  const before = crown.position.clone();
  r.draw();
  assert.equal(crown.position.x, before.x);
  assert.equal(crown.position.y, before.y);
  show.stage.layout = standsLayout(568, 320);
  r.draw();
  const pin = lane.toLocal({ x: 0, y: 0 }, crown);
  const disc = lane.toLocal({ x: 0, y: 0 }, centre);
  assert.ok(Math.hypot(pin.x - disc.x, pin.y - disc.y) < 8);
  for (let i = 48; i < 97; i++) r.step([]);
  assert.equal(lane.getChildByLabel('bench'), null);
  const desk = findPerformer(lane, 'stolen rostrum');
  for (const [head, wig] of [
    ['red', 'amber wig'],
    ['queen', 'white wig'],
    ['general', 'lilac wig'],
  ] as const) {
    const hair = findPerformer(lane, wig);
    const neck = findPerformer(findPerformer(desk, head), 'neck');
    const mark = neck.toLocal({ x: 0, y: 0 }, hair);
    assert.ok(Math.abs(mark.x - 10) < 0.01, head);
    assert.ok(Math.abs(mark.y + 43) < 0.01, head);
  }
  for (let i = 97; i < 149; i++) r.step([]);
  assert.equal(desk.destroyed, true);
  assert.equal(show.stolen, undefined);
  assert.equal(lane.getChildByLabel('bench'), null);
  r.step([]);
  assert.equal(lane.getChildrenByLabel('bench').length, 1);
});

void test('cancelling the airborne appeal clears the detached bench and cancels its single breakup', (t) => {
  const r = courtroom(t);
  r.through(LAST_HIT);
  for (let i = 0; i < 32; i++) r.step([]);
  const { lane, show, sounds } = r;
  const desk = findPerformer(lane, 'stolen rostrum');
  const culprit = findPerformer(lane, 'solar-disc');
  show.extras.clear();
  r.draw();
  assert.equal(desk.destroyed, true);
  assert.equal(culprit.destroyed, true);
  assert.equal(show.stolen, undefined);
  for (let i = 32; i < 180; i++) r.step([]);
  assert.equal(sounds.includes('clear'), false);
  assert.equal(sounds.includes('nova-boom'), false);
  assert.equal(lane.getChildByLabel('bench'), null);
});
