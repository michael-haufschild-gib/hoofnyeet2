import assert from 'node:assert/strict';
import test from 'node:test';
import { AssetLoader, webMedia } from '../../../../packages/assets/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { FuryLoads, prepareFight, prepareTrip } from '../../src/loads';
import { PracticeRoom } from '../../src/practice';
import { FOOTWORK } from '../../src/sim/footwork';
import { choosePerk, rerollPerks } from '../../src/sim/sim';
import { perkTray } from '../../src/sim/gear/loot';
import { powerCount } from '../../src/sim/types/footwork';
import { practiceFixture } from './fixture';
import { FURY_CATALOG } from '../../src/media';
import { blankFury } from '../../src/sim/fresh';
import { FuryArt } from '../../src/view/art';
import {
  FOOTWORK_PICTURES,
  STUNT_SHEETS,
  GUNNER_SHEET,
} from '../../src/view/footwork/pictures';
import { commonPictures } from '../../src/view/pictures';

const pages = new Set([...Object.values(STUNT_SHEETS), GUNNER_SHEET]);
function counter() {
  const paths: string[] = [];
  let peak = 0;
  const pending = new Set<string>();
  const files = new AssetLoader(FURY_CATALOG, {
    ...webMedia(),
    async fetch(url) {
      paths.push(url);
      if (pages.has(url)) pending.add(url);
      peak = Math.max(peak, pending.size);
      return new Response('loaded');
    },
    async decodeImage() {
      return new FakeBitmap(1152, 864);
    },
  });
  const art = new FuryArt(files, (_, url) => pending.delete(url));
  return { art, files, paths, high: () => peak };
}
void test('the opening holds court for the judges and Again reuses it before the full late book arrives', async (t) => {
  const { art, files, paths, high } = counter();
  t.after(() => art.dispose());
  const state = blankFury({ seed: 11 });
  assert.deepEqual(
    commonPictures(state).filter((p) => pages.has(p)),
    [],
  );
  await art.prepareCommon(state);
  assert.deepEqual(
    paths.filter((p) => pages.has(p)),
    [STUNT_SHEETS.LLRR],
  );
  assert.equal(art.stuntProp('LLRR', 7).width, 288);
  assert.equal(art.stuntProp('LLRR', 9).width, 288);
  const issued = paths.length;
  await art.prepareCommon(state);
  assert.equal(paths.length, issued);
  state.stop = 264;
  await art.prepareCommon(state);
  assert.deepEqual(
    FOOTWORK_PICTURES.filter((p) => !art.ready(p)),
    [],
  );
  assert.equal(paths.filter((p) => pages.has(p)).length, 11);
  assert.equal(high(), 3);
  art.dispose();
  assert.equal(files.cpuBytesOf('image'), 0);
});

void test('the seeded verdict books each family before its ticket appears, including both players of the first VHS', async (t) => {
  for (const [seed, stops] of [
    [11, [18, 39, 61, 73, 89, 102, 123, 145, 163, 181]],
    [141, [18, 33, 53, 71, 86, 109, 124, 144, 161, 180]],
  ] as const) {
    const { art, paths } = counter();
    t.after(() => art.dispose());
    const state = blankFury({ seed });
    for (const [index, stop] of stops.entries()) {
      const page = index * 5 + 1;
      assert.equal(powerCount(seed, stop), page - 1);
      assert.equal(powerCount(seed, stop + 1), page);
      const move = FOOTWORK[page - 1];
      if (!move) throw new Error('Missing move');
      const sheet = STUNT_SHEETS[move.opening];
      state.stop = stop - 1;
      await art.prepareCommon(state);
      assert.equal(art.ready(sheet), index === 0);
      state.stop = stop;
      await art.prepareCommon(state);
      assert.equal(art.ready(sheet), true);
      assert.equal(art.ready(GUNNER_SHEET), index >= 7);
      assert.equal(
        paths.filter((p) => pages.has(p)).length,
        index + 1 + (index >= 7 ? 1 : 0),
      );
    }
  }
});

const windowBox = { x: 10, y: 90, width: 300, height: 240 };

void test('the first title drill opens with only its court, two taps and four recorded effects', async (t) => {
  const { host, audio, requests, platform, context } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  assert.equal(await room.open(1), true);
  assert.deepEqual(
    requests.filter((p) => pages.has(p)),
    [STUNT_SHEETS.LLRR],
  );
  assert.deepEqual(requests.filter((p) => p.endsWith('.mp3')).sort(), [
    '/audio/court-clobber.mp3',
    '/audio/kick.mp3',
    '/audio/plush-swing.mp3',
    '/audio/receipt-rip.mp3',
    '/audio/stamp.mp3',
    '/audio/tooth-plink.mp3',
  ]);
  const count = requests.length;
  room.place(windowBox);
  room.press('L');
  room.press('P');
  const before = context.started.length;
  room.perform('LLRR.LL', -1, () => {});
  platform.frame(190);
  assert.equal(context.started.length - before, 4);
  assert.equal(requests.length, count);
  room.dispose();
});

void test('the paid crossing adds the next medal before play and paused rehearsal refuses missing media without fetching', async (t) => {
  const { host, audio, requests, render, platform, stage } =
    await practiceFixture(t);
  const art = new FuryArt(audio.files, render.uploads.stageOpening);
  const seed = 11;
  const state = blankFury({
    seed,
    resume: { ...blankFury({ seed }).checkpoint, stop: 38 },
  });
  await art.prepareCommon(state);
  const silent = new PracticeRoom(host, audio, art);
  const unvoiced = requests.length;
  await assert.rejects(silent.open(1), /Practice sound unavailable/);
  silent.dispose();
  assert.equal(requests.length, unvoiced);
  await prepareFight(art, audio, state);
  const failed = new PracticeRoom(host, audio, art);
  const before = requests.length;
  await assert.rejects(failed.open(6), /Practice pictures unavailable/);
  failed.dispose();
  assert.equal(requests.length, before);
  const loads = new FuryLoads(art, audio);
  state.phase = 'pick';
  state.tally.coins = 20;
  state.offer = perkTray(state, 0);
  loads.anticipate(state);
  await loads.idle();
  assert.equal(
    audio.files.encoded('/arcade/cast/stunt-table.webp')?.length,
    192,
  );
  assert.equal(art.ready(STUNT_SHEETS.LRRL), false);
  assert.equal(rerollPerks(state), true);
  loads.anticipate(state);
  await loads.idle();
  choosePerk(state, 0);
  await prepareTrip(art, audio, state);
  loads.dispose();
  art.keepTrip(state.route, 39);
  assert.equal(requests.filter((p) => p === STUNT_SHEETS.LRRL).length, 1);
  const loaded = requests.length;
  const room = new PracticeRoom(host, audio, art);
  assert.equal(await room.open(6), true);
  room.place(windowBox);
  room.perform('LRRL.LL', 1, () => {});
  platform.frame(500);
  assert.equal(stage.getChildByLabel('Power moves', true)?.visible, true);
  assert.equal(requests.length, loaded);
  room.dispose();
  art.dispose();
});
