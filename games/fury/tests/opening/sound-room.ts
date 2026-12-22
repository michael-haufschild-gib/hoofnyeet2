import type { TestContext } from 'node:test';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  type DeviceClass,
  type MemoryBudget,
} from '../../../../packages/core/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../../packages/testkit/src/index';
import { soundPageFiles } from '../support/sound-page';
import { FuryAudio } from '../../src/audio/audio';
import type { AudioId } from '../../src/audio/ids';
import { theatre } from '../support/theatre';
import { letteringCanvas } from '../support/lettering';

/** Real page audio on a fake device with deterministic recordings and an observed request list. */
export async function soundHall(
  t: TestContext,
  corruptFirst = false,
  deviceClass: DeviceClass = 'mobile',
) {
  const requests: string[] = [];
  const corruptOnce = new Set<string>();
  t.mock.method(globalThis, 'fetch', async (url: unknown) => {
    const path = String(url);
    requests.push(path);
    const corrupt =
      corruptOnce.delete(path) || (corruptFirst && requests.length === 1);
    return new Response(new Uint8Array(corrupt ? 0 : 192));
  });
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({ page: frames, autoplay: 'allowed' });
  const budget: MemoryBudget = createBudget(DEVICE_BUDGETS[deviceClass]);
  const engine = new AudioEngine({
    createContext: () => context,
    budget,
    voices: { music: 2, sfx: 16, ui: 2 },
  });
  const audio = new FuryAudio(
    engine,
    {
      frames,
      haptics: new FakeHaptics(),
      deviceClass,
    },
    soundPageFiles(budget),
  );
  await context.settle();
  t.after(() => engine.dispose());
  const held = (...ids: AudioId[]) =>
    ids.filter((id) => engine.sounds.buffer(id) !== null);
  return {
    requests,
    corruptOnce,
    context,
    engine,
    audio,
    held,
    frames,
    budget,
  };
}

/** The same audio with the browser's image and display font APIs available to the real opening loader. */
export function openingRoom(t: TestContext, side = 2048) {
  theatre(t, side, side);
  letteringCanvas(t);
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: async () => [] },
  });
  return soundHall(t);
}

/** A full-length button recording that can still be playing when the next toggle arrives. */
export async function buttonRoom(t: TestContext) {
  const room = await soundHall(t);
  const { engine, context, frames, audio } = room;
  // At 1.125× the 480 ms recording can outlast two short toggles.
  await engine.sounds.decode(
    'hay-bubble',
    new Uint8Array(0.48 * context.sampleRate),
    {
      group: 'fury:effect:hay-bubble',
      use: 'effect',
    },
  );
  frames.ms += 1000;
  audio.setMix({ music: false, effects: true });
  return room;
}
