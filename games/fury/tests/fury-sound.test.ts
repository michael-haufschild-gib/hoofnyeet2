import assert from 'node:assert/strict';
import test from 'node:test';
import { FakeAudioContext } from '../../../packages/testkit/src/index';
import { FurySound } from '../src/audio/sound';

/**
 * A FurySound on a FakeAudioContext that starts by itself, as a page the
 * player has tapped does, and that context, running. The context refuses
 * its first `refusals` suspends, as a busy or closing device does, and
 * `asked` settles once a suspend is called, before it lands.
 */
async function soundOnFake(refusals = 0) {
  const made: PageContext[] = [];
  let ask = () => {};
  const asked = new Promise<void>((resolve) => {
    ask = resolve;
  });
  class PageContext extends FakeAudioContext {
    private left = refusals;

    constructor() {
      super({ page: { now: () => 0 }, autoplay: 'allowed' });
      made.push(this);
    }

    override suspend(): Promise<void> {
      ask();
      if (this.left === 0) return super.suspend();
      this.left -= 1;
      this.suspendCalls += 1;
      return Promise.reject(
        new DOMException('device busy', 'InvalidStateError'),
      );
    }
  }
  const before: unknown = Reflect.get(globalThis, 'AudioContext');
  Reflect.set(globalThis, 'AudioContext', PageContext);
  const sound = new FurySound({ music: true, effects: true });
  if (before === undefined) Reflect.deleteProperty(globalThis, 'AudioContext');
  else Reflect.set(globalThis, 'AudioContext', before);
  const [context] = made;
  if (context === undefined) throw new Error('FurySound made no AudioContext');
  await context.settle();
  return { sound, context, asked };
}

void test('FurySound resumed while its pause is still suspending the device waits for the suspend to land, then resumes, and the device ends running', async () => {
  const { sound, context, asked } = await soundOnFake();
  const paused = sound.pause();
  await asked;
  const resumed = sound.resume();
  await Promise.all([paused, resumed]);
  await context.settle();
  assert.deepEqual(
    [context.state, context.suspendCalls, context.resumeCalls],
    ['running', 1, 1],
  );
  sound.dispose();
});

void test("FurySound rejects a pause whose suspend the device refuses with the device's error, and its next pause still suspends the device", async () => {
  const { sound, context } = await soundOnFake(1);
  await assert.rejects(sound.pause(), { name: 'InvalidStateError' });
  await sound.pause();
  await context.settle();
  assert.deepEqual([context.state, context.suspendCalls], ['suspended', 2]);
  sound.dispose();
});
