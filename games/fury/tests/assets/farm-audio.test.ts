import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { AudioId } from '../../src/audio/ids';
import {
  levelSounds,
  openingSounds,
  ORBITAL_RECORDINGS,
} from '../../src/audio/stream';
import { prepareTrip } from '../../src/loads';
import { PRACTICE_SOUNDS } from '../../src/practice';
import { FuryPreview } from '../../src/preview';
import { FURY_SAVE } from '../../src/save/save';
import { standardRoute } from '../../src/sim/content/realms';
import { blankFury, checkpointOf } from '../../src/sim/fresh';
import { perkTray } from '../../src/sim/gear/loot';
import { choosePerk, createFury, rerollPerks } from '../../src/sim/sim';
import { PERK_IDS } from '../../src/sim/types/perk-ids';
import { optionsFor, planRun } from '../../src/ui/selection';
import { prepareFury } from '../../src/view/context';
import { openingRoom, soundHall } from '../opening/sound-room';

const LATER = ['boing', 'laugh', 'tooth-plink'] as const;
const deferred = new Set<AudioId>(LATER);
const FARM = { seed: 11, tutorial: true };

void test('Farm with either chart removes only three recordings through Continue and Again', () => {
  const route = standardRoute();
  route.splice(1, 2, 'carnival', 'candy');
  const custom = blankFury({ ...FARM, route });
  const full = levelSounds(custom);
  assert.equal(full.length, 89);
  const first = full.filter((id) => !deferred.has(id));
  assert.equal(first.length, 86);
  const preview = openingSounds(custom).filter((id) => id !== 'boing');
  const save = FURY_SAVE.fresh();
  const free = planRun({ freeLevel: 1 }, save, 11);
  assert.deepEqual(levelSounds(blankFury(optionsFor(free, save, 11))), first);
  for (const tutorial of [true, false]) {
    const fresh = createFury({ ...FARM, tutorial });
    const run = checkpointOf(fresh);
    run.tries = 1;
    run.tally.deaths = 1;
    const restored = FURY_SAVE.parse({
      ...FURY_SAVE.fresh(),
      tutorialDone: !tutorial,
      run,
    });
    const options = optionsFor(planRun('continue', restored), restored);
    const again = createFury({ ...options, retry: 'death' });
    assert.equal(again.checkpoint.tries, 1);
    assert.equal(again.tutorial, tutorial);
    for (const s of [fresh, blankFury(options), again]) {
      assert.deepEqual(openingSounds(s), preview);
      assert.deepEqual(levelSounds(s), first);
    }
  }
});

void test('returning to a full title rehearsal after Farm restores the three retired buffers without refetching', async (t) => {
  const { audio, requests, held } = await soundHall(t);
  await audio.load(PRACTICE_SOUNDS);
  assert.deepEqual(held(...LATER), LATER);
  await audio.prepareLevel(levelSounds(blankFury(FARM)));
  assert.deepEqual(held(...LATER), []);
  const count = requests.length;
  await audio.load(PRACTICE_SOUNDS);
  assert.deepEqual(held(...PRACTICE_SOUNDS), PRACTICE_SOUNDS);
  assert.equal(requests.length, count);
});

void test('every perk, alternate opener and later ticket keeps the full contact and fight lists', () => {
  const geared = PERK_IDS.map((id) => blankFury({ seed: 11, perks: [id] }));
  const routes = standardRoute().flatMap((id) => [
    blankFury({ seed: 11, route: [id] }),
    blankFury({ seed: 11, route: [id, 'farm'] }),
  ]);
  const save = FURY_SAVE.fresh();
  const starts = ['challenge', 'stroke', { freeLevel: 2 }] as const;
  const tickets = starts.map((mode) =>
    blankFury(optionsFor(planRun(mode, save, 11), save, 11)),
  );
  for (const s of [...geared, ...routes, ...tickets]) {
    assert.ok(openingSounds(s).includes('boing'));
    const sounds = levelSounds(s);
    assert.deepEqual(
      LATER.filter((id) => sounds.includes(id)),
      LATER,
    );
  }
  assert.ok(openingSounds(blankFury(FARM), 1).includes('boing'));
});

void test('an imported Farm bank still adds its own laser and armed Jaws recordings', () => {
  const resume = blankFury(FARM).checkpoint;
  resume.tally.hits = 90;
  resume.tally.lastSpecial = { atHit: 85, uses: 17 };
  resume.tally.orbitalAt = 17;
  resume.tally.drawnSpecial = 'orbital';
  resume.auto = { weapon: 'jaws', copy: false };
  const s = blankFury({ ...FARM, resume });
  for (const ids of [openingSounds(s), levelSounds(s)]) {
    assert.deepEqual(
      ORBITAL_RECORDINGS.filter((id) => !ids.includes(id)),
      [],
    );
    assert.ok(ids.includes('tooth-plink'));
    assert.equal(ids.includes('laugh'), false);
  }
});

void test('Farm preview and muted Play defer three files until a rerolled Cod requires a successful trip', async (t) => {
  const { audio, held, requests, corruptOnce } = await openingRoom(t, 128);
  const options = { ...FARM, seed: 32 };
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(options, { music: true, effects: true });
  await setImmediate();
  assert.ok(requests.includes('/audio/kick.mp3'));
  audio.setMix({ music: false, effects: false });
  const opening = prepareFury(audio, options);
  preview.clear();
  const { art } = await opening;
  try {
    const s = createFury(options);
    const first = levelSounds(s);
    assert.deepEqual(held(...first), first);
    assert.deepEqual(held(...LATER), []);
    for (const id of LATER)
      assert.equal(requests.includes('/audio/' + id + '.mp3'), false);
    const count = requests.length;
    audio.setMix({ music: true, effects: true });
    await audio.prepareLevel(
      levelSounds(
        createFury({ ...options, resume: s.checkpoint, retry: 'death' }),
      ),
    );
    assert.equal(requests.length, count);

    s.phase = 'pick';
    s.tally.coins = 10;
    s.offer = perkTray(s, 0);
    assert.equal(rerollPerks(s), true);
    assert.equal(s.offer[0], 'cod');
    choosePerk(s, 0);
    const path = '/audio/boing.mp3';
    corruptOnce.add(path);
    await assert.rejects(prepareTrip(art, audio, s), /boing/);
    assert.equal(requests.filter((url) => url === path).length, 1);
    assert.deepEqual(held(...LATER), ['laugh', 'tooth-plink']);
    const retry = requests.length;
    await prepareTrip(art, audio, s);
    assert.deepEqual(
      requests.slice(retry).filter((url) => url.endsWith('.mp3')),
      [path],
    );
    const next = blankFury({ seed: s.seed, resume: checkpointOf(s, 'next') });
    assert.deepEqual(held(...LATER), LATER);
    assert.deepEqual(held(...levelSounds(next)), levelSounds(next));
  } finally {
    art.dispose();
  }
});
