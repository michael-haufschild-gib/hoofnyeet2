import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import { outfitCell, outfitPages } from '../../src/content/outfit';
import { prepareFight, prepareTrip } from '../../src/loads';
import { FuryPreview } from '../../src/preview';
import { checkpointOf } from '../../src/sim/fresh';
import { choosePerk, createFury } from '../../src/sim/sim';
import { PERK_IDS } from '../../src/sim/types/perk-ids';
import { fittedSheets, paperSheets } from '../../src/ui/paper/pictures';
import { prepareFury } from '../../src/view/context';
import { gearIcon } from '../../src/view/pictures';
import { costumePath } from '../../src/view/players/program';
import { PonyView } from '../../src/view/pony-view';
import { openingRoom } from '../opening/sound-room';
import { perfectBot, recordFury } from '../support/fury-bot';

const PAGES = (
  ['bridle', 'farrier', 'saddlebag', 'sidecar', 'tack'] as const
).map(costumePath);
const plates = (paths: string[]) =>
  paths.filter((path) => PAGES.includes(path));

void test('an ungeared Farm preview and Play leave all five fitting sheets off the wire and still cache every prize illustration', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const options = { seed: 11, tutorial: true };
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(options, { music: true, effects: true });
  await setImmediate();
  assert.deepEqual(plates(requests), []);
  const play = prepareFury(audio, options);
  preview.clear();
  const { art } = await play;
  try {
    const printed: string[] = [];
    paperSheets((path) => {
      printed.push(path);
      return art.prints.get(path);
    });
    assert.deepEqual(
      { loaded: plates(requests).sort(), printed: plates(printed) },
      { loaded: [], printed: [] },
    );
    for (const id of PERK_IDS) {
      const path = gearIcon(id);
      assert.equal(art.ready(path), true, id);
      assert.match(art.prints.get(path), /^data:image\/webp;base64,/, id);
      assert.equal(requests.filter((url) => url === path).length, 1, id);
    }
  } finally {
    art.dispose();
  }
});

void test('the first purchase waits for its missing shoe sheet, retries, and reuses it through Pause, restore and Again', async (t) => {
  const { audio, requests } = await openingRoom(t, 576);
  const options = { seed: 11 };
  const { art } = await prepareFury(audio, options);
  const { state } = recordFury(options, perfectBot, (s) => s.phase === 'pick');
  const shoes = '/arcade/cast/farrier.webp';
  let attempts = 0;
  const fetch = globalThis.fetch;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === shoes && ++attempts <= 3)
      return new Response('', { status: 404 });
    return fetch(url, init);
  });
  try {
    choosePerk(state, state.offer.indexOf('pinball'));
    assert.equal(state.phase, 'travel');
    assert.deepEqual(fittedSheets(art, state.perks), {});
    const blocked = assert.rejects(
      prepareTrip(art, audio, state),
      /Illustration unavailable/,
    );
    for (const delay of LOAD_POLICY.backoffMs) {
      await setImmediate();
      t.mock.timers.tick(delay);
    }
    await blocked;
    assert.equal(art.ready(shoes), false);
    await prepareTrip(art, audio, state);
    assert.equal(attempts, 4);
    assert.deepEqual(plates(requests), [shoes]);
    const reads = t.mock.method(audio.files, 'encoded');
    const pause = fittedSheets(art, state.perks);
    assert.match(pause['--paper-farrier'] ?? '', /data:image\/webp;base64,/);
    assert.equal(reads.mock.callCount(), 0);
    const at = requests.length;
    audio.files.bitmap(shoes)?.close();
    assert.equal((await audio.files.redecode(shoes)).width, 576);
    const resume = checkpointOf(state, 'next');
    const retry = createFury({ ...options, resume, retry: 'death' });
    await prepareFight(art, audio, retry);
    assert.deepEqual(fittedSheets(art, retry.perks), pause);
    assert.equal(art.cutout('farrier', 1).width, 144);
    assert.equal(requests.length, at);
  } finally {
    art.dispose();
  }
});

void test('a Continue with a promoted machine, baggage and wig prepares the belt and every worn plate before Pause', async (t) => {
  const { audio, requests } = await openingRoom(t, 576);
  const seed = 11;
  const resume = createFury({
    seed,
    perks: ['fridge', 'magnet', 'fridge', 'wig'],
  }).checkpoint;
  resume.stop = 8;
  const options = { seed, resume };
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(options, { music: true, effects: false });
  await setImmediate();
  const staged: string[] = [];
  const play = prepareFury(audio, options, (_texture, url) => staged.push(url));
  preview.clear();
  const { art } = await play;
  try {
    const needed = PAGES.filter((p) => p !== costumePath('farrier'));
    assert.deepEqual(plates(requests).sort(), needed);
    assert.deepEqual(plates(staged).sort(), needed);
    assert.equal(art.ready(costumePath('coldcase')), true);
    const reads = t.mock.method(audio.files, 'encoded');
    const pause = fittedSheets(art, resume.perks);
    assert.deepEqual(Object.keys(pause).sort(), [
      '--paper-bridle',
      '--paper-promotions',
      '--paper-saddlebag',
      '--paper-sidecar',
      '--paper-tack',
    ]);
    assert.equal(reads.mock.callCount(), 0);
  } finally {
    art.dispose();
  }
});

void test('each individual fitting uses only its booked pages when the pony changes into it', async (t) => {
  const { audio } = await openingRoom(t);
  const { art } = await prepareFury(audio, { seed: 11 });
  const parts = t.mock.method(art, 'cutout');
  try {
    for (const id of PERK_IDS) {
      const state = createFury({ seed: 11, perks: [id] });
      await art.prepareOutfit(state.perks);
      parts.mock.resetCalls();
      const pony = new PonyView(art);
      try {
        pony.update(state, state.time, 0, 1);
        const used = new Set(parts.mock.calls.map((call) => call.arguments[0]));
        const allowed = new Set<string>(outfitPages(state.perks));
        assert.ok(used.has(outfitCell(id)[0]), id);
        for (const page of used) {
          assert.ok(art.ready(costumePath(page)), id + ' needs ' + page);
          if (PAGES.includes(costumePath(page)))
            assert.ok(allowed.has(page), id);
        }
      } finally {
        pony.view.destroy({ children: true });
        pony.shadow.destroy({ context: true });
      }
    }
  } finally {
    art.dispose();
  }
});
