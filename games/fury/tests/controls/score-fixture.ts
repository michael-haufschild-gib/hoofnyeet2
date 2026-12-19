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

const DURATIONS = {
  marrow: 0.6,
  'frog-tom': 0.56,
  'clack-block': 0.48,
  'peanut-gallery': 0.52,
  'tooth-plink': 0.6,
};

/** Decoder, device latency and autoplay options for the music fixture. */
export interface ScorePlayback {
  outputLatency?: number;
  autoplay?: 'allowed' | 'gesture';
  untrimmed?: boolean;
}

/** Decode the band's one-shots on the same mobile engine and budget as the fight. */
export async function scoreDesk(
  track: TrackId,
  { outputLatency = 0.04, autoplay = 'allowed', untrimmed }: ScorePlayback = {},
) {
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({
    page: frames,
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
  const takes = { ...DURATIONS, upgrade: 178_560 / 44_100, [track]: 30 };
  for (const [id, duration] of Object.entries(takes)) {
    const take = untrimmed && id === 'marrow' ? 14_400 / 22_050 : duration;
    const bytes = new Uint8Array(Math.round(context.sampleRate * take));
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
  return { audio, engine, context, frames, music: audio.music, takes };
}
