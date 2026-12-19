import type { TestContext } from 'node:test';
import { AudioEngine, planCue } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  hashSeed,
  stream,
} from '../../../../packages/core/src/index';
import type { CuePlayer } from '../../../../packages/host/src/index';
import {
  type FakeAudioOptions,
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import { FURY_CUES, type FuryCue } from '../../src/audio/cues';
import { FuryCues } from '../../src/audio/player';
import { furySim } from '../../src/sim/def';

/**
 * Fury's sound on a page whose context is made with `o`, 'kick' decoded,
 * and the views' cue player over it: each named cue planned as the host's
 * CuePlanner.named plans it (now, from a stream keyed by its key) and
 * played on the engine.
 */
export async function furySoundPage(
  t: TestContext,
  o: Partial<FakeAudioOptions>,
) {
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({ page: frames, ...o });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.desktop),
    voices: { music: 2, sfx: 16, ui: 4 },
  });
  const haptics = new FakeHaptics();
  const audio = new FuryAudio(engine, { frames, haptics });
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string) =>
      new Response(new Uint8Array(url === '/audio/candy.mp3' ? 9600 : 4800)),
  );
  await audio.load(['kick']);
  const s = furySim.create({ seed: 11 }, []);
  const player: CuePlayer = {
    play(cue, key) {
      const rule = FURY_CUES.named[cueOf(cue)];
      const rng = stream(11, `cue:${cue}`, hashSeed(key));
      const plan = planCue(rule, undefined, s, { cue, key, whenS: 0 }, rng);
      if (plan !== null) engine.play(plan);
    },
  };
  const cues = new FuryCues(player, audio);
  return { frames, context, engine, audio, haptics, cues };
}

function isCue(name: string): name is FuryCue {
  return Object.hasOwn(FURY_CUES.named, name);
}

function cueOf(name: string): FuryCue {
  if (isCue(name)) return name;
  throw new RangeError(`no named cue ${name}`);
}
