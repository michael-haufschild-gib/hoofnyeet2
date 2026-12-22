import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { FURY_CUES } from '../src/audio/cues';
import { AUDIO_IDS, FURY_SOUNDS } from '../src/audio/ids';
import { TRACKS } from '../src/sim/chart/music';

const AUDIO = new URL('../../../public/audio/', import.meta.url);

interface Delivered {
  id: string;
  filename: string;
}

function delivered(): Delivered[] {
  const manifest: { artifacts: Delivered[] } = JSON.parse(
    readFileSync(new URL('manifest.json', AUDIO), 'utf8'),
  );
  return manifest.artifacts;
}

void test('AUDIO_IDS names exactly the 167 recordings public/audio/manifest.json ships, each a file over 100 bytes', () => {
  const files = delivered();
  assert.equal(files.length, 167);
  assert.deepEqual(
    [...new Set(files.map((file) => file.id))].sort(),
    [...AUDIO_IDS].sort(),
  );
  const small = files.filter(
    (file) => statSync(new URL(file.filename, AUDIO)).size <= 100,
  );
  assert.deepEqual(small, []);
});

void test('the old menu click, wing flap, ejector, title and four instruments stay off the live soundtrack', () => {
  const eager = new Set<string>(FURY_SOUNDS);
  const cold = AUDIO_IDS.filter((id) => !(id in TRACKS) && !eager.has(id));
  assert.deepEqual(cold, [
    'ui-click',
    'flap',
    'eject',
    'main',
    'frog-tom',
    'clack-block',
    'marrow',
    'peanut-gallery',
  ]);
});

/** Every sound a rule of FURY_CUES can play. */
function soundsOf(): Set<string> {
  const rules = [
    ...Object.values(FURY_CUES.named),
    ...Object.values(FURY_CUES.on),
  ];
  const sounds = new Set<string>();
  for (const rule of rules)
    if (typeof rule.sound === 'string') sounds.add(rule.sound);
  return sounds;
}

void test('all 235 rules of FURY_CUES including the rising flume and its rockets play a sound from the effects catalogue', () => {
  assert.equal(FURY_CUES.named['both-barrels'].sound, 'upgrade');
  assert.equal(FURY_CUES.named['kill-rupture'].sound, 'blood-bag');
  assert.equal(FURY_CUES.named['kill-bouquet'].sound, 'bouquet-chomp');
  for (const cue of ['hoof-three', 'hoof-two', 'hoof-one'] as const)
    assert.equal(FURY_CUES.named[cue].sound, 'gumboot');
  for (const cue of ['guard-left', 'guard-right'] as const) {
    assert.equal(FURY_CUES.named[cue].sound, 'rebound');
    assert.equal(FURY_CUES.named[cue].max, 1);
    assert.equal(FURY_CUES.named[cue].gapMs, 42);
  }
  assert.equal(FURY_CUES.named.parry.sound, 'tooth-plink');
  assert.equal(FURY_CUES.named['flume-dive']?.sound, 'water');
  assert.equal(FURY_CUES.named['flume-breach'].sound, 'water');
  assert.equal(FURY_CUES.named['rib-snap'].sound, 'gore-ignite');
  assert.equal(FURY_CUES.named['scrap-wah'].sound, 'lose');
  const loaded = new Set<string>(FURY_SOUNDS);
  const played = soundsOf();
  assert.equal(
    Object.keys(FURY_CUES.named).length + Object.keys(FURY_CUES.on).length,
    235,
  );
  assert.deepEqual(
    [...played].filter((sound) => !loaded.has(sound)),
    [],
  );
});

void test('hoof shifts and enemy approaches use a soft footfall and leave the button pop to menus', () => {
  for (const cue of ['arrival', 'pony-paw', 'pony-footfall'] as const)
    assert.equal(FURY_CUES.named[cue].sound, 'gumboot');
  const played = soundsOf();
  assert.equal(FURY_CUES.named.whiff.sound, 'plush-swing');
  assert.equal(FURY_CUES.named['pony-pant'].sound, 'plush-swing');
  assert.equal(played.has('flap'), false);
  assert.equal(played.has('hay-bubble'), false);
  assert.equal(played.has('ui-click'), false);
});
