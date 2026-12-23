import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { channelAt } from '../../../../../packages/rig/src/index';
import { THROW_FROM } from '../../../src/sim/chart/compose';
import { lobSpan, stepScripts } from '../../../src/sim/combat/scripts';
import { REALMS } from '../../../src/sim/content/realms';
import type { ActorId } from '../../../src/sim/content/roster';
import { CIRCUIT } from '../../../src/sim/content/worlds';
import { createFury } from '../../../src/sim/sim';
import { STRIKE } from '../../../src/sim/tuning';
import type { Rank } from '../../../src/sim/types/types';
import { FuryArt } from '../../../src/view/art';
import { seatJudges } from '../../../src/view/gear/judges';
import { costumePath } from '../../../src/view/players/program';
import { Pitch } from '../../../src/view/players/pitch';
import { Player } from '../../../src/view/players/player';
import { booking } from '../../../src/view/players/roles';
import { marchingSheep } from '../../combat/entrants';
import { standsLayout } from '../../controls/stand-fixture';
import { rehearseClimax } from '../../convoy/press-stage';
import { findPerformer } from '../../headliners/rehearsal';
import { stepOnce } from '../../support/fury-bot';
import { theatre } from '../../support/theatre';

function pair(t: TestContext, actor: ActorId, joint = 'root') {
  const art = new FuryArt();
  const full = new Player(actor, art);
  const still = new Player(actor, art);
  still.setMotion('reduced');
  const index = channelAt(booking(actor).rig, joint, 'rotate');
  t.after(() => {
    full.view.destroy({ children: true });
    still.view.destroy({ children: true });
    art.dispose();
  });
  const check = (angle: number) => {
    const expected = still.pose.local.slice();
    const turn = (full.pose.local[index] ?? 0) - (expected[index] ?? 0);
    assert.ok(
      Math.abs(turn - angle * full.facing) < 1e-6,
      actor + ' turns ' + joint + ' by ' + turn,
    );
    expected[index] = full.pose.local[index] ?? 0;
    assert.deepEqual(full.pose.local, expected);
    assert.deepEqual(full.contact, still.contact);
    assert.deepEqual(full.muzzle, still.muzzle);
  };
  return { full, still, art, check };
}

void test('the two waiting sheep trade a look across the pony without moving a foot or the kick socket', (t) => {
  const s = createFury({ seed: 11, tutorial: true });
  const left = pair(t, 'sheep', 'face');
  const right = pair(t, 'sheep', 'face');
  for (const [tick, a, b] of [
    [536, 0, 0],
    [568, -0.37, 0],
    [631, 0, -0.37],
    [631, 0, -0.37],
    [704, 0, 0],
  ] as const) {
    while (s.step < tick) stepOnce(s);
    for (const [side, actor, angle] of [
      [-1, left, a],
      [1, right, b],
    ] as const) {
      const e = s.enemies.find((x) => x.side === side && x.actor === 'sheep');
      assert.ok(e?.wait && e.d === STRIKE);
      actor.full.update(e, e.d, s.time);
      actor.still.update(e, e.d, s.time);
      actor.check(angle);
    }
  }
});

void test('the next two Farm arrivals can gesture in place and lose the gesture on the first frame of flight', (t) => {
  const s = createFury({ seed: 11, tutorial: true });
  for (const [tick, actor, bone] of [
    [868, 'hindMan', 'swing'],
    [1131, 'foreMan', 'actor'],
  ] as const) {
    while (s.step < tick) stepOnce(s);
    const e = s.enemies.find((x) => x.actor === actor);
    assert.ok(e?.wait && e.d === STRIKE);
    const { full, still, check } = pair(t, actor, bone);
    for (const body of [full, still]) body.update(e, e.d, s.time);
    check(-0.37);
    for (const body of [full, still]) body.flail(0.28);
    check(0);
  }
});

void test('throwers at all 24 stops stay alive after their last release without reloading or replacing the round', (t) => {
  const follow: Partial<Record<ActorId, string>> = {
    rooster: 'toque',
    magicRabbit: 'whiskers',
    cheddar: 'moon',
    guinea: 'panic',
  };
  for (const [stop, realm] of REALMS.entries()) {
    const seed = 111;
    const resume = { ...createFury({ seed }).checkpoint, stop };
    const s = createFury({ seed, resume });
    const side = stop < CIRCUIT ? -1 : 1;
    const e = marchingSheep(s, 0, side);
    const actor = realm.cast.thrower[0];
    if (!actor) throw new Error('Missing thrower at ' + stop);
    const bone = follow[actor];
    e.actor = actor;
    e.kind = 'thrower';
    e.ammo = side === 1 ? 2 : 1;
    e.d = THROW_FROM;
    e.x = side * e.d;
    e.path = { type: 'hold', d: e.d };
    const beat = s.grid.beat;
    const span = lobSpan(beat);
    e.next = span;
    const { full, still, art, check } = pair(t, actor, bone);
    const puppet = full.view.children[0];
    const arms = [
      new Pitch(full, art, realm.shot),
      new Pitch(still, art, realm.shot),
    ];
    const draw = (time: number, turn: number) => {
      for (const arm of arms) arm.pose(e, e.d, s.time + time, beat);
      check(turn);
    };
    const release = () => {
      draw(0, 0);
      stepScripts(s);
      for (const arm of arms) {
        const held = arm.grip;
        const shot = arm.fire(e, s.time, 0);
        assert.equal(shot.part, held);
        assert.equal(arm.grip, null);
        shot.part.view.destroy({ children: true });
      }
      check(0);
    };
    release();
    if (e.ammo) {
      draw(0.31, 0);
      s.time = e.next - span;
      release();
    }
    assert.equal(e.ammo, 0);
    draw(0.24, 0);
    const recovered = full.pose.local.slice();
    draw(0.24 + (span - 0.24) * 0.36, bone ? -0.42 : 0);
    assert.notDeepEqual(full.pose.local, recovered, actor);
    draw(span, bone ? 0.14 : 0);
    draw(e.next - beat - s.time, 0);
    assert.equal(full.view.children.length, 1);
    assert.equal(full.view.children[0], puppet);
  }
});

async function courtArt(t: TestContext) {
  const art = theatre(t, 576, 432);
  await art.load(costumePath('tribunal'));
  await art.load(costumePath('objection'));
  return art;
}

function verdict(t: TestContext, art: FuryArt, grade: Rank) {
  const { extras, show, lane } = rehearseClimax(
    t,
    createFury({ seed: 11 }),
    290,
  );
  seatJudges({ ...show, art }, grade);
  return { extras, lane };
}

void test('the hammer sweeps into a planted strike and the Queen sends her heart from her lips', async (t) => {
  const { extras, lane } = verdict(t, await courtArt(t), 'S');
  const judge = findPerformer(lane, 'red');
  const arm = findPerformer(judge, 'gavel');
  const block = findPerformer(judge, 'block');
  // The two painted contact points in the local space of the swinging judge.
  const mallet = () => judge.toLocal({ x: -26.08, y: -102.96 }, arm);
  extras.update(0.29);
  let last = mallet();
  for (let i = 1; i <= 21; i++) {
    extras.update(1 / 120);
    const tip = mallet();
    assert.ok(
      Math.hypot(tip.x - last.x, tip.y - last.y) < 8,
      'gavel skipped at ' + i,
    );
    if (i >= 15) {
      const target = judge.toLocal({ x: -1, y: -39 }, block);
      assert.ok(Math.hypot(tip.x - target.x, tip.y - target.y) < 0.2);
    }
    last = tip;
  }
  extras.update(0.761 - 0.29 - 21 / 120);
  const queen = findPerformer(lane, 'queen');
  const kiss = findPerformer(queen, 'heart');
  const lips = queen.toLocal(
    { x: -33.88, y: -19.6 },
    findPerformer(queen, 'neck'),
  );
  assert.equal(kiss.visible, true);
  assert.ok(Math.hypot(kiss.x - lips.x, kiss.y - lips.y) < 1);
});

void test('the swinging shoes stay tucked under all three robes from the gavel to the splash', async (t) => {
  const { extras, lane } = verdict(t, await courtArt(t), 'S');
  const rows = ['red', 'queen', 'general'].map((name) => {
    const judge = findPerformer(lane, name);
    return {
      coat: findPerformer(judge, 'collar'),
      boot: findPerformer(judge, 'buckled shoe'),
      sock: findPerformer(judge, 'stocking'),
      edge: name === 'queen' ? -6 : -24,
    };
  });
  extras.update(0.18);
  let reach = 0;
  for (let i = 0; i < 214; i++) {
    extras.update(1 / 120);
    for (const { coat, boot, sock, edge } of rows) {
      // Outer ends of the painted cuffs must remain behind the coat.
      assert.ok(coat.toLocal({ x: edge, y: 0 }, boot).y <= coat.height);
      assert.ok(coat.toLocal({ x: 13, y: 0 }, sock).y <= coat.height);
      reach = Math.max(reach, Math.abs(boot.rotation));
    }
  }
  assert.ok(reach > 0.5);
});

void test('each judge flips the scorecard up from the lap and lowers it with the free hand above the floor', async (t) => {
  const { extras, lane } = verdict(t, await courtArt(t), 'S');
  let prior = 0;
  for (const moment of [0.47, 0.64, 1.15, 1.92]) {
    extras.update(moment - prior);
    prior = moment;
    for (const name of ['red', 'queen', 'general']) {
      const judge = findPerformer(lane, name);
      const grip = findPerformer(judge, 'score hand');
      const point = judge.toLocal({ x: 0, y: 0 }, grip);
      assert.ok(point.y < 0, name + ' wrist below feet');
      assert.equal(Math.sign(point.x), name === 'general' ? -1 : 1);
    }
  }
});

void test('through the grin and splash the Admiral keeps his chin moving smoothly and his palm on the full downstroke', async (t) => {
  const art = await courtArt(t);
  for (const grade of ['S', 'A', 'B', 'C'] as const) {
    const { extras, lane } = verdict(t, art, grade);
    const joint = (label: string) => findPerformer(lane, label);
    const neck = findPerformer(joint('general'), 'neck');
    extras.update(0.5);
    let last = neck.rotation;
    let peak = last;
    for (let i = 61; i <= 200; i++) {
      extras.update(1 / 120);
      const angle = neck.rotation;
      assert.ok(Math.abs(angle - last) < 0.06, grade + ' chin at ' + i);
      last = angle;
      peak = Math.max(peak, angle);
      if (i >= 114 && i <= 130) {
        const hand = joint('glove').toGlobal({ x: -26.64, y: -60.08 });
        const tip = joint('lever').toGlobal({ x: 31, y: 6 });
        assert.ok(Math.hypot(hand.x - tip.x, hand.y - tip.y) < 0.1);
      }
    }
    assert.ok(peak > 0.3);
  }
});

void test('only a splash on the general sends the fan up first and Red peeking after it before both settle', (t) => {
  const s = createFury({ seed: 11 });
  const { show, cast, lane, extras } = rehearseClimax(t, s, 290);
  const play = (grade: Rank, rich: boolean, reduced: boolean) => {
    cast.motion = reduced ? 'reduced' : 'full';
    show.stage.layout = standsLayout(320, 568);
    seatJudges(show, grade, rich);
    const bench = findPerformer(lane, 'bench');
    const fan = findPerformer(bench, 'fan');
    const wig = findPerformer(bench, 'white wig');
    const boards = ['red', 'queen', 'general', 'toilet'].map((role) =>
      findPerformer(findPerformer(bench, role), 'paddle'),
    );
    const take = (dt: number) => {
      extras.update(dt);
      return {
        hand: Math.round(100 * fan.y),
        shield: Math.round(100 * fan.rotation),
        wig: Math.round(100 * wig.y),
        scores: boards.map((board) => {
          assert.equal(board.visible, true);
          return [Math.round(100 * board.x), Math.round(100 * board.y)];
        }),
      };
    };
    const before = take(1.38);
    const shield = take(0.09);
    const peer = take(0.12);
    show.stage.layout = standsLayout(568, 320);
    assert.deepEqual(take(0), peer);
    assert.equal(findPerformer(bench, 'white wig'), wig);
    const reset = take(0.25);
    extras.clear();
    assert.equal(fan.destroyed, true);
    return { before, shield, peer, reset };
  };
  for (const grade of ['S', 'A', 'B', 'C'] as const) {
    const dirty = grade === 'A' || grade === 'B';
    const quiet = play(grade, dirty, true);
    const full = play(grade, dirty, false);
    assert.deepEqual(full.before, quiet.before);
    assert.ok(full.shield.hand < quiet.shield.hand - 700);
    assert.equal(full.shield.wig, quiet.shield.wig);
    assert.equal(full.peer.hand, quiet.peer.hand - 800);
    assert.equal(full.peer.shield, 48);
    assert.equal(full.peer.wig, quiet.peer.wig - 600);
    assert.deepEqual(full.peer.scores, quiet.peer.scores);
    assert.deepEqual(full.reset, quiet.reset);
    if (dirty) {
      const clean = play(grade, false, false);
      assert.deepEqual(clean, play(grade, false, true));
      assert.equal(clean.shield.hand, quiet.shield.hand);
      assert.equal(clean.peer.wig, quiet.peer.wig);
      // Only the Admiral's own paddle should follow his recoil.
      assert.notDeepEqual(clean.peer.scores[2], full.peer.scores[2]);
      assert.deepEqual(
        clean.peer.scores.slice(0, 2),
        full.peer.scores.slice(0, 2),
      );
    }
  }
});
