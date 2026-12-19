import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { type BudgetCaps, createBudget, err } from '@kiln/core';
import { SoundBank } from '../src/index.ts';
import { FakeAudioBuffer, FakeAudioContext, Page } from './support/rig.ts';

const CAPS: BudgetCaps = {
  gpu: 1_000_000,
  imageCopies: 1_000_000,
  audio: 40_000,
  encodedAudio: 1_000_000,
};

/** A bank on a fake at 1 kHz (one decoded sample per encoded byte), counting its decodes and keeping each group's latest audio line. */
function bank() {
  const context = new FakeAudioContext({ page: new Page(0), sampleRate: 1000 });
  const decodes: number[] = [];
  const decode = context.decodeAudioData.bind(context);
  context.decodeAudioData = (data) => {
    decodes.push(data.byteLength);
    return decode(data);
  };
  const budget = createBudget<'run' | 'level-1' | 'level-2'>(CAPS);
  const lines = new Map<string, number>();
  const hold = budget.hold.bind(budget);
  budget.hold = (group, line, bytes) => {
    if (line === 'audio') lines.set(group, bytes);
    hold(group, line, bytes);
  };
  const sounds = new SoundBank<string, 'run' | 'level-1' | 'level-2'>(
    context,
    budget,
  );
  return { context, decodes, budget, lines, sounds };
}

void test('decode works on a copy, so the loader bytes stay whole, meters 4 bytes per sample and channel on the group audio line, and shares one decode per sound', async () => {
  const { decodes, budget, sounds } = bank();
  const bytes = new Uint8Array(2000);
  const first = sounds.decode('coin', bytes, { group: 'run', use: 'effect' });
  const again = sounds.decode('coin', bytes, { group: 'run', use: 'effect' });
  const [a, b] = await Promise.all([first, again]);
  assert.equal(bytes.byteLength, 2000);
  assert.deepEqual(decodes, [2000]);
  assert.deepEqual(
    [a.ok && a.value.length, b.ok && b.value.length],
    [2000, 2000],
  );
  const later = await sounds.decode('coin', bytes, {
    group: 'run',
    use: 'effect',
  });
  assert.deepEqual([later.ok, decodes.length], [true, 1]);
  assert.deepEqual([budget.used('audio'), sounds.bytes], [8000, 8000]);
  assert.equal(sounds.buffer('coin')?.length, 2000);
  assert.equal(sounds.buffer('ghost'), null);
});

void test('music past the audio cap goes least recently used first, while pinned tracks, effects and the track just decoded stay', async () => {
  const { budget, sounds } = bank();
  const music = (group: 'level-1' | 'level-2') => ({
    group,
    use: 'music' as const,
  });
  await sounds.decode('coin', new Uint8Array(2000), {
    group: 'run',
    use: 'effect',
  });
  await sounds.decode('farm', new Uint8Array(3000), music('level-1'));
  await sounds.decode('candy', new Uint8Array(3000), music('level-1'));
  sounds.buffer('farm');
  await sounds.decode('boss', new Uint8Array(3000), music('level-2'));
  assert.deepEqual(
    ['coin', 'farm', 'candy', 'boss'].map((id) => sounds.buffer(id) !== null),
    [true, true, false, true],
  );
  assert.equal(budget.used('audio'), 32_000);
  sounds.pin(['farm', 'boss']);
  await sounds.decode('moon', new Uint8Array(3000), music('level-2'));
  assert.deepEqual(
    ['coin', 'farm', 'boss', 'moon'].map((id) => sounds.buffer(id) !== null),
    [true, true, true, true],
  );
  assert.equal(budget.used('audio'), 44_000);
  sounds.pin(['farm', 'moon']);
  assert.deepEqual(
    ['coin', 'farm', 'boss', 'moon'].map((id) => sounds.buffer(id) !== null),
    [true, true, false, true],
  );
  assert.equal(budget.used('audio'), 32_000);
});

void test('release drops a group decoded or decoding and zeroes only its audio line, leaving what the render host holds for it', async () => {
  const { budget, sounds } = bank();
  budget.hold('level-1', 'gpu', 5000);
  await sounds.decode('farm', new Uint8Array(1000), {
    group: 'level-1',
    use: 'music',
  });
  const late = sounds.decode('wind', new Uint8Array(500), {
    group: 'level-1',
    use: 'effect',
  });
  sounds.release('level-1');
  assert.deepEqual(
    await late,
    err('wind: its group level-1 was released while it decoded'),
  );
  assert.deepEqual(
    [
      sounds.buffer('farm'),
      sounds.buffer('wind'),
      budget.used('audio'),
      budget.used('gpu'),
    ],
    [null, null, 0, 5000],
  );
});

void test('a sound two groups decode is decoded once and stays until the last of them lets go, metered on the first holder and moved to the next when it goes', async () => {
  const { decodes, budget, lines, sounds } = bank();
  await sounds.decode('farm', new Uint8Array(1000), {
    group: 'level-1',
    use: 'music',
  });
  await sounds.decode('farm', new Uint8Array(1000), {
    group: 'level-2',
    use: 'music',
  });
  assert.deepEqual([...lines], [['level-1', 4000]]);
  const wind = sounds.decode('wind', new Uint8Array(500), {
    group: 'level-1',
    use: 'effect',
  });
  const windToo = sounds.decode('wind', new Uint8Array(500), {
    group: 'level-2',
    use: 'effect',
  });
  sounds.release('level-1');
  const landed = await Promise.all([wind, windToo]);
  assert.deepEqual(
    landed.map((r) => r.ok && r.value.length),
    [500, 500],
  );
  assert.deepEqual(decodes, [1000, 500]);
  assert.deepEqual(
    [sounds.buffer('farm')?.length, sounds.buffer('wind')?.length],
    [1000, 500],
  );
  assert.deepEqual(
    [[...lines], budget.used('audio')],
    [
      [
        ['level-1', 0],
        ['level-2', 6000],
      ],
      6000,
    ],
  );
  sounds.release('level-2');
  assert.deepEqual(
    [sounds.buffer('farm'), sounds.buffer('wind'), lines.get('level-2')],
    [null, null, 0],
  );
});

void test('a sound a group holds as an effect is never evicted as music past the cap, until that group lets go of it', async () => {
  const { lines, sounds } = bank();
  const bytes = new Uint8Array(3000);
  await sounds.decode('boss', bytes, { group: 'run', use: 'effect' });
  await sounds.decode('boss', bytes, { group: 'level-1', use: 'music' });
  await sounds.decode('boss', bytes, { group: 'run', use: 'music' });
  await sounds.decode('farm', bytes, { group: 'level-1', use: 'music' });
  await sounds.decode('candy', bytes, { group: 'level-2', use: 'music' });
  await sounds.decode('moon', bytes, { group: 'level-2', use: 'music' });
  assert.deepEqual(
    ['boss', 'farm', 'candy', 'moon'].map((id) => sounds.buffer(id) !== null),
    [true, false, true, true],
  );
  sounds.release('run');
  assert.deepEqual([...lines.values()], [0, 12_000, 24_000]);
  await sounds.decode('wind', bytes, { group: 'level-2', use: 'music' });
  assert.deepEqual(
    ['boss', 'candy', 'moon', 'wind'].map((id) => sounds.buffer(id) !== null),
    [false, true, true, true],
  );
});

void test('a decode that fails, or one without a context, resolves an error value naming the sound and never rejects', async () => {
  const { sounds } = bank();
  assert.deepEqual(
    await sounds.decode('empty', new Uint8Array(0), {
      group: 'run',
      use: 'effect',
    }),
    err('empty: EncodingError: cannot decode'),
  );
  const none = new SoundBank(null, createBudget(CAPS));
  assert.deepEqual(
    await none.decode('coin', new Uint8Array(10), {
      group: 'run',
      use: 'effect',
    }),
    err('coin: there is no audio context'),
  );
});

void test('a hard ending fades to zero on both channels once per decode without moving the attack or the beat', async () => {
  const { context, sounds } = bank();
  const clip = new FakeAudioBuffer(2, 1000, 1000);
  const loop = new FakeAudioBuffer(2, 1000, 1000);
  clip.getChannelData(0).fill(0.5);
  clip.getChannelData(1).fill(-0.125);
  loop.getChannelData(0).fill(0.5);
  context.decodeAudioData = async () => clip;
  const bytes = new Uint8Array(100);
  const held = await sounds.decode('meat-spin', bytes, {
    group: 'run',
    use: 'effect',
  });
  if (!held.ok) throw new Error(held.error);
  assert.equal(held.value, clip);
  assert.equal(clip.length, 1000);
  for (const [i, amplitude] of [0.5, -0.125].entries()) {
    const pcm = clip.getChannelData(i);
    assert.equal(pcm[0], amplitude);
    assert.equal(pcm[976], amplitude);
    assert.equal(
      pcm.slice(-14).some((sample) => sample !== 0),
      false,
    );
    assert.equal(Math.abs(pcm[999] ?? 1), 0);
    const before = Math.abs(pcm[981] ?? 0);
    assert.ok(before > 0 && before < Math.abs(amplitude));
    const tail = pcm.slice(-24);
    for (let n = 1; n < tail.length; n++)
      assert.ok(Math.abs(tail[n] ?? 0) <= Math.abs(tail[n - 1] ?? 0));
    await sounds.decode('meat-spin', bytes, {
      group: 'level-1',
      use: 'effect',
    });
    assert.deepEqual(pcm.slice(-24), tail);
  }
  context.decodeAudioData = async () => loop;
  await sounds.decode('farm', bytes, { group: 'run', use: 'music' });
  assert.equal(loop.getChannelData(0)[999], 0.5);
});

void test('gapless and padded Meat Copter decodes start on the same frame and fade at the same last blade', async () => {
  const encoded = new Uint8Array(
    readFileSync(
      new URL('../../../public/audio/meat-spin.mp3', import.meta.url),
    ),
  );
  const original = encoded.slice();
  for (const rate of [22050, 48000]) {
    for (const tagged of [true, false]) {
      const { context, sounds } = bank();
      const scale = rate / 22050;
      const end = Math.round(29106 * scale);
      const lead = tagged ? 0 : Math.round(576 * scale);
      const clip = new FakeAudioBuffer(
        1,
        Math.round((tagged ? 29106 : 30528) * scale),
        rate,
      );
      const pcm = clip.getChannelData(0);
      pcm[lead] = 0.375;
      pcm[lead + 1] = -0.75;
      pcm.fill(-0.171, lead + end - Math.ceil(rate * 0.025), lead + end);
      context.decodeAudioData = async () => clip;
      const result = await sounds.decode('meat-spin', encoded, {
        group: 'run',
        use: 'effect',
      });
      if (!result.ok) throw new Error(result.error);
      assert.deepEqual(Array.from(pcm.slice(0, 3)), [0.375, -0.75, 0]);
      assert.equal(pcm[end - Math.round(rate * 0.024)], Math.fround(-0.171));
      const fading = Math.abs(pcm[end - Math.round(rate * 0.018)] ?? 0);
      assert.ok(fading > 0.065 && fading < 0.104);
      assert.equal(pcm[end - Math.round(rate * 0.009)], 0);
      assert.equal(
        pcm
          .subarray(end - Math.floor(rate * 0.014))
          .some((sample) => sample !== 0),
        false,
      );
      assert.ok(Math.abs(pcm[end - 1] ?? 1) < 0.00001);
      assert.ok(Math.abs(pcm[end - 2] ?? 1) < 0.0001);
      assert.equal(pcm[end] ?? 0, 0);
      assert.deepEqual(encoded, original);
    }
  }
});
