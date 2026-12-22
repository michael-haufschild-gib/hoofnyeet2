import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { FuryPreview } from '../../src/preview';
import { FURY_SAVE } from '../../src/save/save';
import { optionsFor, planRun } from '../../src/ui/selection';
import { prepareFury } from '../../src/view/context';
import { openingRoom } from '../opening/sound-room';

const MIX = { music: true, effects: true };
const WIND = '/audio/wind.mp3';
const BAND = '/arcade/bandwagon.webp';
const SHOP = '/arcade/gear/fridge.webp';

function free(level: number) {
  const save = FURY_SAVE.fresh();
  return optionsFor(planRun({ freeLevel: level }, save, 11), save);
}

void test('the Moon to Farm guide keeps common late prizes and sound through Play without a second request', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  const farm = free(1);
  preview.select(free(5), MIX);
  await setImmediate();
  const band = audio.files.bitmap(BAND);
  const shop = audio.files.bitmap(SHOP);
  assert.equal(band?.width, 128);
  assert.equal(shop?.width, 128);
  assert.equal(audio.files.encoded(WIND)?.length, 192);
  assert.equal(audio.files.encoded('/audio/moon.mp3')?.length, 192);
  preview.select(farm, MIX);
  await setImmediate();
  assert.equal(audio.files.encoded('/audio/moon.mp3'), null);
  assert.equal(audio.files.encoded('/audio/farm.mp3')?.length, 192);
  assert.equal(audio.files.bitmap(BAND), band);
  assert.equal(audio.files.bitmap(SHOP), shop);
  assert.equal(audio.files.encoded(WIND)?.length, 192);
  const play = prepareFury(audio, farm);
  preview.clear();
  const { art } = await play;
  try {
    assert.equal(art.ready(BAND), true);
    assert.equal(art.ready(SHOP), true);
    assert.deepEqual(
      requests.filter((file, i) => requests.indexOf(file) !== i),
      [],
    );
  } finally {
    art.dispose();
  }
  assert.equal(audio.files.cpuBytesOf('image'), 0);
});

void test('the Farm preview borrows only existing prizes and drops a borrowed effect on mute', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  const farm = free(1);
  preview.select(farm, MIX);
  await setImmediate();
  assert.deepEqual(
    requests.filter((file) => file === WIND || file === BAND || file === SHOP),
    [],
  );
  preview.select(free(5), MIX);
  await setImmediate();
  preview.select(farm, MIX);
  await setImmediate();
  const shop = audio.files.bitmap(SHOP);
  assert.equal(shop?.width, 128);
  assert.equal(audio.files.encoded(WIND)?.length, 192);
  preview.select(farm, { music: true, effects: false });
  await setImmediate();
  assert.equal(audio.files.encoded(WIND), null);
  assert.equal(audio.files.bitmap(SHOP), shop);
  assert.equal(requests.filter((file) => file === SHOP).length, 1);
  preview.clear();
  assert.equal(shop?.width, 0);
  assert.equal(audio.files.cpuBytes, 0);
});
