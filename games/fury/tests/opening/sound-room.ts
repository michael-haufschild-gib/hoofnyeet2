import type { TestContext } from 'node:test';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  type DeviceClass,
} from '../../../../packages/core/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../../packages/testkit/src/index';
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
  t.mock.method(globalThis, 'fetch', async (url: unknown) => {
    requests.push(String(url));
    return new Response(
      new Uint8Array(corruptFirst && requests.length === 1 ? 0 : 192),
    );
  });
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({ page: frames, autoplay: 'allowed' });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: { music: 2, sfx: 16, ui: 2 },
  });
  const audio = new FuryAudio(engine, {
    frames,
    haptics: new FakeHaptics(),
    deviceClass,
  });
  await context.settle();
  t.after(() => engine.dispose());
  const held = (...ids: AudioId[]) =>
    ids.filter((id) => engine.sounds.buffer(id) !== null);
  return { requests, context, engine, audio, held, frames };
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
