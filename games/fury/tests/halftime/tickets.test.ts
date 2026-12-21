import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import { levelSounds } from '../../src/audio/stream';
import { FuryLoads, prepareFight, prepareTrip } from '../../src/loads';
import { FuryPreview } from '../../src/preview';
import {
  bossAmmo,
  bossAt,
  plusOneAt,
  standardRoute,
  type RealmId,
} from '../../src/sim/content/realms';
import { partnerOf } from '../../src/sim/content/venues';
import { blankFury } from '../../src/sim/fresh';
import { perkTray } from '../../src/sim/gear/loot';
import {
  choosePerk,
  createFury,
  rerollPerks,
  stepFury,
} from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { prepareFury } from '../../src/view/context';
import { PARTS } from '../../src/view/players/directory';
import { wardrobe } from '../../src/view/players/pages';
import {
  actorPath,
  costumePath,
  headlinerPath,
  stopArt,
} from '../../src/view/players/program';
import { openingRoom } from '../opening/sound-room';

const PRIZES = [
  actorPath('piggy'),
  actorPath('braces'),
  costumePath('spares'),
  costumePath('tongues'),
];

function bookedWave(
  seed: number,
  stop: number,
  route: RealmId[] = standardRoute(),
  wave = 1,
) {
  const resume = { ...blankFury({ seed }).checkpoint, stop };
  const s = createFury({ seed, route, resume });
  s.phase = 'lull';
  s.since = -1;
  s.wave = wave;
  stepFury(s);
  assert.equal(s.phase, 'wave');
  return s;
}

void test('the ninth stop books only the recordings used by its actual kiss, skittles or rest ticket', () => {
  const bills = [
    [11, [], []],
    [1, ['braces', 'frenchie'], ['beak-french', 'smacker']],
    [
      4,
      ['gutterBall', 'pulletPin', 'pulletPin', 'pulletPin'],
      ['bowl-movement'],
    ],
  ] as const;
  for (const [seed, actors, sounds] of bills) {
    const s = bookedWave(seed, 8);
    assert.deepEqual(
      s.chart.filter((n) => n.kind === 'pinata').map((n) => n.actor),
      actors,
    );
    const clips = levelSounds(s);
    assert.ok(clips.includes('beat-box'));
    assert.deepEqual(
      clips.filter((id) =>
        ['beak-french', 'smacker', 'bowl-movement'].includes(id),
      ),
      sounds,
    );
  }
});

void test('a ninth-stop rest skips exactly the four prize sheets through title, Play and Again without cutting the crowd or either boss', async (t) => {
  const { audio, requests, held } = await openingRoom(t, 128);
  const s = bookedWave(11, 8);
  const options = { seed: s.seed, resume: s.checkpoint };
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(options, { music: true, effects: true });
  await setImmediate();
  assert.ok(requests.includes(actorPath('tnt')));
  assert.deepEqual(
    requests.filter((p) => PRIZES.includes(p)),
    [],
  );
  const play = prepareFury(audio, options);
  preview.clear();
  const { art } = await play;
  try {
    const cast = stopArt(s.route, s.stop);
    assert.deepEqual(
      new Set([...cast].filter((p) => !art.ready(p))),
      new Set(PRIZES),
    );
    assert.ok(art.ready(costumePath('halftime')));
    assert.deepEqual(
      held('beak-french', 'smacker', 'bowl-movement', 'beat-box'),
      ['beat-box'],
    );
    const before = requests.slice();
    await prepareFight(art, audio, blankFury({ ...options, retry: 'death' }));
    assert.deepEqual(requests, before);
    assert.deepEqual(
      requests.filter((p) => PRIZES.includes(p)),
      [],
    );
  } finally {
    art.dispose();
  }
});

void test('the eighth shop reserves the seeded arrival once through a reroll and travel mounts each real prize costume', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  for (const seed of [11, 1, 4]) {
    const next = bookedWave(seed, 8);
    const s = blankFury({ seed, resume: { ...next.checkpoint, stop: 7 } });
    const art = new FuryArt(audio.files);
    const loads = new FuryLoads(art, audio);
    const from = requests.length;
    const prizes = next.chart.filter((n) => n.kind === 'pinata');
    const expected = new Set(prizes.length ? PRIZES : []);
    const incoming = () =>
      requests.slice(from).filter((p) => PRIZES.includes(p));
    try {
      s.phase = 'pick';
      s.tally.coins = 20;
      s.offer = perkTray(s, 0);
      loads.anticipate(s);
      await loads.idle();
      assert.deepEqual(new Set(incoming()), expected);
      for (const path of expected) assert.equal(art.ready(path), false, path);
      assert.equal(rerollPerks(s), true);
      loads.anticipate(s);
      await loads.idle();
      choosePerk(s, 0);
      await prepareTrip(art, audio, s);
      art.keepTrip(s.route, 8);
      assert.equal(incoming().length, expected.size);
      for (const path of expected) assert.ok(art.ready(path), path);
      for (const { actor } of prizes) {
        assert.equal(art.actor(actor).width, 192);
        for (const part of wardrobe(art, actor))
          assert.equal(part.width, 144, actor);
      }
    } finally {
      loads.dispose();
      art.dispose();
    }
  }
});

void test('a late rest keeps the spring coin on a custom route and every return with a sprung resident', () => {
  for (const [seed, stop, route] of [
    [11, 8, ['pier', 'farm']],
    [2, 14, standardRoute()],
    [0, 24, standardRoute()],
    [0, 48, standardRoute()],
    [3, 90, standardRoute()],
    [1, 202, standardRoute()],
  ] as const) {
    const s = bookedWave(seed, stop, [...route]);
    assert.equal(
      s.chart.some((n) => n.kind === 'pinata'),
      false,
    );
    const spring = s.chart.some((n) => n.kind === 'spring');
    assert.equal(spring, stop <= 48);
    for (const group of ['opening', 'all', 'travel'] as const) {
      const broad = stopArt(s.route, stop, group);
      const booked = stopArt(s.route, stop, group, undefined, seed);
      assert.ok(PRIZES.every((p) => broad.has(p)));
      assert.deepEqual(
        new Set([...broad].filter((p) => !booked.has(p))),
        new Set(spring ? [] : PRIZES),
      );
    }
  }
});

function missingPictures(route: RealmId[], seed: number, stop: number) {
  const paths = stopArt(route, stop, 'all', undefined, seed);
  const company = new Set([bossAt(route, stop).actor]);
  const guest = plusOneAt(route, stop);
  if (guest) company.add(guest.actor);
  const required = new Set([...company].map(headlinerPath));
  const actors = new Set(
    [...company].flatMap((actor) => [actor, bossAmmo(actor)]),
  );
  for (const wave of [0, 1]) {
    const s = bookedWave(seed, stop, route, wave);
    for (const { kind, actor } of s.chart) {
      actors.add(actor);
      const partner = partnerOf(actor);
      if (partner) actors.add(partner);
      if (kind === 'spring' || kind === 'pinata')
        required.add(actorPath('piggy'));
      if (kind === 'pinata') required.add(costumePath('spares'));
    }
  }
  for (const actor of actors) {
    required.add(actorPath(actor));
    const row = PARTS.get(actor);
    if (row) required.add(costumePath(row.page));
  }
  return [...required].filter((p) => !paths.has(p));
}

void test('seeded cast sheets cover both wave charts, every billed boss and its ammo on ordinary, reversed, short and returning tours', () => {
  const tour = standardRoute();
  const routes: RealmId[][] = [
    tour,
    [...tour].reverse(),
    ['farm'],
    ['candy', 'farm'],
    ['pier', 'farm'],
  ];
  const stops = [...Array.from({ length: 36 }, (_, i) => i), 48, 90, 100, 202];
  for (const route of routes)
    for (const seed of [0, 1, 4, 11])
      for (const stop of stops)
        assert.deepEqual(
          missingPictures(route, seed, stop),
          [],
          [route[0], seed, stop].join('/'),
        );
});

for (const [seed, stop, page] of [
  [1, 7, '/arcade/cast/tongues.webp'],
  [11, 17, '/arcade/cast/stunt-court.webp'],
] as const) {
  void test(`a missing ${page} blocks the crossing after a failed perk reservation and Retry restores the same ticket`, async (t) => {
    const { audio, requests } = await openingRoom(t, 128);
    const art = new FuryArt(audio.files);
    const loads = new FuryLoads(art, audio);
    const s = blankFury({
      seed,
      resume: { ...blankFury({ seed }).checkpoint, stop },
    });
    const backoff = async () => {
      await setImmediate();
      for (const delay of LOAD_POLICY.backoffMs) {
        t.mock.timers.tick(delay);
        await setImmediate();
      }
    };
    try {
      await prepareFight(art, audio, s);
      assert.equal(art.ready(page), false);
      const outgoing = art.actor('piggy');
      assert.ok(outgoing.width > 1);
      t.mock.timers.enable({ apis: ['setTimeout'] });
      const request = globalThis.fetch;
      const offline = t.mock.method(globalThis, 'fetch', async (url: string) =>
        url === page ? new Response(null, { status: 404 }) : request(url),
      );
      s.phase = 'pick';
      s.offer = perkTray(s, 0);
      loads.anticipate(s);
      await backoff();
      await loads.idle();
      assert.match(String(loads.lastFailedLoad), /Illustration unavailable/);
      choosePerk(s, 0);
      const failed = assert.rejects(
        prepareTrip(art, audio, s),
        /Illustration unavailable/,
      );
      await backoff();
      await failed;
      assert.equal(art.ready(page), false);
      assert.equal(art.actor('piggy'), outgoing);
      assert.equal(outgoing.destroyed, false);
      offline.mock.restore();
      const before = requests.length;
      await prepareTrip(art, audio, s);
      assert.deepEqual(requests.slice(before), [page]);
      loads.enter();
      assert.equal(loads.lastFailedLoad, null);
      assert.equal(art.get(page).width, 128);
    } finally {
      loads.dispose();
      art.dispose();
    }
  });
}
