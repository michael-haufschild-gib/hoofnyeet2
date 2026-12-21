import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeSave } from '../../../../packages/core/src/index';
import { FakePlatform } from '../../../../packages/testkit/src/index';
import { openVibration } from '../../src/audio/vibration';
import { FuryCues } from '../../src/audio/player';
import { FURY_CUES } from '../../src/audio/cues';
import { VIBRATION_SAVE } from '../../src/save/vibration';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { furySoundPage } from '../support/sound-page';

void test('only a wound, defeat or finishing blow can buzz through the entire named sound bank', () => {
  const map = Object.entries(FURY_CUES.named).flatMap(([name, cue]) =>
    cue.hapticMs === undefined ? [] : [[name, cue.hapticMs]],
  );
  assert.deepEqual(map, [
    ['boss-boom', 32],
    ['boss-crack', 32],
    ['hurt', 18],
    ['death', 24],
  ]);
  assert.deepEqual(
    Object.entries(FURY_CUES.on).filter(
      ([, cue]) => cue.hapticMs !== undefined,
    ),
    [],
  );
});

void test('one spent SPECIAL taps on launch and its later contacts and POWER moves stay quiet', async (t) => {
  const { frames, cues, haptics } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  const s = chargedWave();
  marchingSheep(s, 3, 1);
  playButtons(s);
  cues.at(s.step, s);
  assert.deepEqual(haptics.pulses, []);
  const events = playButtons(s, 'S');
  assert.equal(events.find((e) => e.type === 'special')?.stage, 'fire');
  cues.at(s.step, s);
  assert.deepEqual(haptics.pulses, [22]);
  frames.ms += 5000;
  playButtons(s);
  cues.at(s.step, s);
  cues.play('seat-impact');
  cues.play('last-laugh');
  s.step += 1;
  s.meter.special = {
    id: 'quake',
    startTick: s.step,
    atHit: 0,
    caught: [],
    footwork: { code: 'LLRR.LL', side: -1 },
  };
  cues.at(s.step, s);
  assert.deepEqual(haptics.pulses, [22]);
});

void test('overlapping damage, a lethal hit, the victory crack and its debris cannot start a chain of vibration', async (t) => {
  const { frames, cues, haptics, phone } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  cues.play('hurt');
  cues.play('death');
  frames.ms += 2999;
  cues.play('hurt');
  assert.deepEqual(haptics.pulses, [18]);
  frames.ms += 1;
  cues.play('boss-crack');
  cues.play('jaw-pop');
  cues.play('boss-boom');
  frames.ms += 3999;
  phone.emit('hidden');
  cues.play('hurt');
  assert.deepEqual(haptics.pulses, [18, 32]);
  phone.emit('visible');
  cues.play('death');
  assert.deepEqual(haptics.pulses, [18, 32, 24]);
});

void test('turning off vibration keeps the speakers live and changes only the phone preference', async (t) => {
  const { frames, cues, engine, context, haptics, audio, phone } =
    await furySoundPage(t, { autoplay: 'allowed' });
  const device = audio.vibration;
  if (!device) assert.fail('Phone switch missing');
  device.toggle();
  assert.equal(device.enabled.get(), false);
  assert.equal(device.temporary.get(), false);
  assert.deepEqual(
    [...phone.kv.stored],
    [[VIBRATION_SAVE.key, encodeSave(VIBRATION_SAVE, { enabled: false })]],
  );
  cues.play('hurt');
  cues.play('kick-good');
  assert.deepEqual(haptics.pulses, []);
  assert.equal(context.started.length, 1);
  frames.ms += 5000;
  phone.kv.external(
    VIBRATION_SAVE.key,
    encodeSave(VIBRATION_SAVE, { enabled: true }),
  );
  cues.play('hurt');
  assert.deepEqual(haptics.pulses, [18]);
  await engine.dispose();
  frames.ms += 5000;
  phone.kv.external(
    VIBRATION_SAVE.key,
    encodeSave(VIBRATION_SAVE, { enabled: false }),
  );
  assert.equal(device.enabled.get(), true);
  device.pulse(22);
  assert.deepEqual(haptics.pulses, [18]);
});

void test('a blocked preference disables feedback immediately and reports that the change lasts this session', async (t) => {
  const { audio, phone, cues } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  phone.kv.writes = 'blocked';
  const device = audio.vibration;
  if (!device) assert.fail('Phone switch missing');
  device.toggle();
  cues.play('boss-crack');
  assert.deepEqual(
    [
      device.enabled.get(),
      device.temporary.get(),
      phone.haptics.pulses,
      phone.kv.stored.size,
    ],
    [false, true, [], 0],
  );
});

void test('spectators get no vibration on a genuine launch or a boss finish even with hardware present', async (t) => {
  const { audio, haptics } = await furySoundPage(t, { autoplay: 'allowed' });
  const s = chargedWave();
  marchingSheep(s, 3, 1);
  const watching = new FuryCues({ suppressHaptics: true, play() {} }, audio);
  playButtons(s, 'S');
  assert.equal(s.meter.special?.startTick, s.step);
  watching.at(s.step, s);
  watching.play('boss-crack');
  assert.deepEqual(haptics.pulses, []);
});

void test('the device preference reads only booleans and keeps unsupported platforms out of settings', () => {
  assert.deepEqual(VIBRATION_SAVE.parse({ enabled: false }), {
    enabled: false,
  });
  for (const raw of [null, [], true, { enabled: 0 }, { enabled: 'off' }])
    assert.deepEqual(VIBRATION_SAVE.parse(raw), { enabled: true });
  for (const deviceClass of ['desktop', 'mobile'] as const) {
    const caps = {
      vibration:
        deviceClass === 'desktop' ? ('supported' as const) : ('none' as const),
    };
    const phone = new FakePlatform({ deviceClass, caps });
    assert.equal(openVibration(phone), null);
    assert.equal(phone.kv.stored.size, 0);
  }
});
