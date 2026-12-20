import assert from 'node:assert/strict';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
} from '../../../../packages/core/src/index';
import { HOST_VOICES } from '../../../../packages/host/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import type { TrackId } from '../../src/sim/chart/music';

/** Decoder, device latency and autoplay options for the music fixture. */
export interface ScorePlayback {
  outputLatency?: number;
  render?: FakeFrames;
  autoplay?: 'allowed' | 'gesture';
}

/** Decode the round and its victory sting on the same mobile engine and budget as the fight. */
export async function scoreDesk(
  track: TrackId,
  { outputLatency = 0.04, autoplay = 'allowed', render }: ScorePlayback = {},
) {
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({
    page: render ?? frames,
    autoplay,
    outputLatency,
  });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: HOST_VOICES,
  });
  await context.settle();
  const audio = new FuryAudio(engine, { frames, haptics: new FakeHaptics() });
  const takes = { win: 4, [track]: 30 };
  for (const [id, duration] of Object.entries(takes)) {
    const bytes = new Uint8Array(Math.round(context.sampleRate * duration));
    assert.equal(
      (
        await engine.sounds.decode(id, bytes, {
          group: id,
          use: id === track ? 'music' : 'effect',
        })
      ).ok,
      true,
    );
  }
  return { audio, engine, context, frames, music: audio.music };
}
