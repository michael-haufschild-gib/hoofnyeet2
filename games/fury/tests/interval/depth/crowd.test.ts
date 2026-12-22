import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../../src/sim/content/realms';
import { Crowd } from '../../../src/view/arena/crowd';
import { TRACKSIDE } from '../../../src/view/arena/supporters';
import { letteringCanvas, posterLines } from '../../support/lettering';
import { isPaintedSprite, theatre } from '../../support/theatre';

const FRAME = { time: 1, dt: 0, half: 595, edge: 352, scroll: 0, phase: 0 };
const PITCH = 128 * 0.78;

async function theatreSeats(t: TestContext) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const crowd = new Crowd(art);
  t.after(() =>
    crowd.view.destroy({ children: true, context: true, style: true }),
  );
  const [row, faces, signs] = crowd.view.children;
  if (!row || !faces || !signs) assert.fail('Missing spectator layers');
  const seat = (cell: number, scroll = 0) => {
    const body = row.children.find(
      (fan) => Math.abs(fan.x * 0.78 + scroll - cell * PITCH) < 0.01,
    );
    if (!isPaintedSprite(body)) assert.fail('Missing cell ' + cell);
    return body;
  };
  const slogans = () =>
    signs.children
      .filter((b) => b.visible)
      .sort((a, b) => a.x - b.x)
      .flatMap((b) => posterLines(b.children).map((words) => words.text));
  return { art, crowd, seat, slogans, faces, row };
}

void test('every world keeps all three locals within two seats of centre with distinct visiting fans and no adjacent twins', async (t) => {
  const { art, crowd, seat } = await theatreSeats(t);
  const route = standardRoute();
  for (const [stop, id] of route.entries()) {
    await art.prepareStop(route, stop);
    const locals = TRACKSIDE[id].crowd.map((who) =>
      'fan' in who ? art.fan(who.fan) : art.actor(who.actor),
    );
    const cast = (seed: number, at: number) => {
      crowd.setRealm(id, seed, at);
      crowd.update(FRAME);
      const flanks = [-2, -1, 1, 2].map((cell) => seat(cell).texture);
      for (const face of locals) assert.ok(flanks.includes(face), id);
      assert.equal(new Set(flanks).size, 4);
      const company = [-3, -2, -1, 0, 1, 2, 3].map(
        (cell) => seat(cell).texture,
      );
      const visitors = company.filter((face) => !locals.includes(face));
      assert.equal(visitors.length, 2);
      assert.equal(new Set(visitors).size, 2);
      for (const guest of visitors)
        assert.equal(guest.source, art.fan('cowFan').source);
      return company;
    };
    const first = cast(71933, stop);
    const returnTrip = cast(71933, stop + 24);
    assert.notEqual(first[1], returnTrip[1]);
    assert.equal(returnTrip.filter((face) => !first.includes(face)).length, 2);
    assert.notEqual(first[1], cast(71934, stop)[1]);
    const replay = cast(71933, stop);
    for (const [i, face] of first.entries()) assert.equal(replay[i], face);
    for (const start of [-3, 4, 11]) {
      const scroll = (start + 3) * PITCH;
      crowd.update({ ...FRAME, scroll });
      for (let i = start; i < start + 7; i++)
        assert.notEqual(seat(i, scroll).texture, seat(i + 1, scroll).texture);
    }
    art.keepTrip(route, stop);
  }
});

void test('the Flume heckler keeps both reviews while the touring signs change on L42 and recover after rotation', async (t) => {
  const { art, crowd, seat, slogans } = await theatreSeats(t);
  await art.prepareStop(standardRoute(), 17);
  const reviews = (stop: number) => {
    crowd.setRealm('flume', 71933, stop);
    crowd.update(FRAME);
    const front = slogans();
    assert.equal(front.length, 3);
    assert.ok(front.includes('NO\nDIVING'));
    const owner = seat(-2).texture;
    crowd.update({ ...FRAME, half: 151, edge: 124, scroll: 14 * PITCH });
    crowd.update({ ...FRAME, hanging: true });
    assert.equal(seat(-2).texture, owner);
    assert.deepEqual(slogans(), front);
    crowd.splash(-2 * PITCH, 0x7ed321, 0.5);
    crowd.update({ ...FRAME, time: 1.31, dt: 0.31 });
    assert.ok(slogans().includes('NO\nPULSE'));
    return front;
  };
  const first = reviews(17);
  const next = reviews(41);
  assert.equal(next.filter((line) => first.includes(line)).length, 1);
  assert.deepEqual(reviews(17), first);
});

void test('the arriving cheer produces two vaults, a flinch and a planted protest with smaller swings in reduced motion', async (t) => {
  const { art, crowd, seat } = await theatreSeats(t);
  await art.prepareStop(standardRoute(), 0);
  const play = (motion: Crowd['motion']) => {
    crowd.motion = motion;
    crowd.setRealm('farm', 0, 0);
    crowd.update(FRAME);
    const flanks = [-1, 1].map((cell) => seat(cell));
    const sheep = flanks.find((fan) => fan.texture === art.actor('sheep'));
    const goose = flanks.find((fan) => fan.texture === art.actor('goose'));
    if (!sheep || !goose) assert.fail('Missing sheep or goose');
    const cow = seat(-2);
    const standing = sheep.height;
    const launch = goose.y;
    const point = cow.y;
    const wave = (age: number) => {
      crowd.update({ ...FRAME, time: 1 + 128 / 2400 + age, dt: 1 / 30 });
      return launch - goose.y;
    };
    crowd.cheer(0);
    assert.equal(wave(-0.01), 0);
    const first = wave(0.16);
    const fold = sheep.height / standing;
    const middle = wave(0.26);
    const protest = point - cow.y;
    const second = wave(0.36);
    assert.equal(wave(0.59), 0);
    assert.equal(sheep.height, standing);
    return { first, fold, middle, protest, second };
  };
  const full = play('full');
  assert.ok(full.first > 19 && full.second > 19);
  assert.equal(full.middle, 0);
  assert.ok(full.fold < 0.7);
  assert.ok(full.protest > 0 && full.protest < 10);
  const quiet = play('reduced');
  assert.ok(quiet.first > 0 && quiet.first < 8);
  assert.ok(quiet.fold > 0.85 && quiet.fold < 1);
});

void test('the neighbours double take at a real gap, pull away as its owner climbs back and leave no witnesses after a flatten', async (t) => {
  const { art, crowd, seat, row, faces, slogans } = await theatreSeats(t);
  await art.prepareStop(standardRoute(), 0);
  crowd.setRealm('farm', 11, 0);
  crowd.update(FRAME);
  const victim = seat(-1);
  const left = seat(-2);
  const right = seat(0);
  const clean = slogans();
  assert.equal(crowd.knock(-PITCH, -1), true);
  assert.equal(victim.visible, false);
  for (let frame = 1; frame <= 125; frame++) {
    if (frame % 5 === 0) crowd.cheer(0);
    crowd.update({ ...FRAME, time: 1 + frame / 30, dt: 1 / 30 });
    if (frame === 30) {
      assert.equal(crowd.knock(-PITCH, 1), false);
      assert.ok(left.rotation > 0.28 && right.rotation < -0.28);
    }
    if (frame === 109) assert.equal(victim.visible, false);
    if (frame === 116) {
      assert.equal(victim.visible, true);
      assert.ok(left.rotation < -0.22 && right.rotation > 0.22);
    }
  }
  assert.deepEqual(slogans(), clean);
  assert.equal(seat(-1), victim);
  assert.equal(crowd.knock(-PITCH, 1), true);
  crowd.flatten();
  assert.equal(row.children.filter((fan) => fan.visible).length, 0);
  assert.equal(faces.children.filter((eye) => eye.visible).length, 0);
  assert.deepEqual(slogans(), []);
});

void test('a three-second rave under six hits per second keeps a low protest and a high vault at both phone draw rates', async (t) => {
  const { art, crowd, seat } = await theatreSeats(t);
  await art.prepareStop(standardRoute(), 0);
  for (const hz of [15, 30]) {
    crowd.setRealm('farm', 0, 0);
    crowd.update(FRAME);
    const cow = seat(-2);
    const goose = [-1, 1]
      .map((cell) => seat(cell))
      .find((fan) => fan.texture === art.actor('goose'));
    if (!goose) assert.fail('Missing goose');
    const low = cow.y;
    const high = goose.y;
    let leaps = 0;
    crowd.rave(3);
    for (let i = 0; i < 3 * hz; i++) {
      if ((i * 6) % hz < 6) crowd.cheer(i % 2 ? -85 : 85);
      crowd.update({ ...FRAME, time: 1 + i / hz, dt: 1 / hz });
      if (high - goose.y > 18) leaps++;
      assert.ok(low - cow.y <= 9.01 && high - goose.y <= 31.01);
      assert.equal(cow.x, -256);
      assert.equal(goose.tint, 0xffffff);
    }
    assert.ok(leaps >= hz / 2, hz + ' Hz');
  }
});

void test('a cheering skeleton keeps its eye clear of the aisle on both legs of the tour and both returns', async (t) => {
  const { art, crowd, faces, row } = await theatreSeats(t);
  const route = standardRoute();
  for (const stop of [5, 17, 29, 41]) {
    const id = route[stop % route.length];
    if (!id) assert.fail('Missing stop');
    await art.prepareStop(route, stop);
    const bones = art.actor('skeleton');
    for (const seed of [1, 11, 71933]) {
      crowd.setRealm(id, seed, stop);
      crowd.rave(9);
      let glances = 0;
      for (let frame = 0; frame < 270; frame++) {
        const time = 4 + frame / 30;
        if (frame === 5 || frame === 65) crowd.cheer(0);
        crowd.update({
          ...FRAME,
          time,
          dt: 1 / 30,
          phase: ((time * 8) / 3) % 1,
        });
        for (const eye of faces.children) {
          if (!eye.visible || eye.label !== 'crowd eye') continue;
          const x = Math.round(eye.x / 128) * 128;
          assert.ok(Math.abs(x - eye.x) <= 56, id + ' at ' + frame);
          const fan = row.children.find((body) => body.x === x);
          if (isPaintedSprite(fan) && fan.texture === bones) glances++;
        }
      }
      assert.ok(glances > 0, id + ' skeleton on duty');
    }
  }
});
