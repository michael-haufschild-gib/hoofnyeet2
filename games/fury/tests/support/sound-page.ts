import type { TestContext } from 'node:test';
import { AssetLoader, webMedia } from '../../../../packages/assets/src/index';
import { FURY_CATALOG } from '../../src/media';
import {
  AudioEngine,
  type EngineContext,
  planCue,
} from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  type MemoryBudget,
  hashSeed,
  stream,
} from '../../../../packages/core/src/index';
import type { CuePlayer } from '../../../../packages/host/src/index';
import {
  type FakeAudioOptions,
  FakeAudioContext,
  type FakeFrames,
  FakeHaptics,
  FakePlatform,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import { FURY_CUES, type FuryCue } from '../../src/audio/cues';
import { FuryCues } from '../../src/audio/player';
import { furySim } from '../../src/sim/def';

/** A title and its first arena use the same real loader on the test page. */
export function soundPageFiles(budget: MemoryBudget) {
  return new AssetLoader(FURY_CATALOG, webMedia(), budget);
}

/** Give the mixer a real loader on the same budget as its decoded sounds. */
export function soundOnFrames(
  engine: AudioEngine<EngineContext>,
  frames: FakeFrames,
  budget: MemoryBudget,
) {
  return new FuryAudio(
    engine,
    { frames, haptics: new FakeHaptics() },
    soundPageFiles(budget),
  );
}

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
  const phone = new FakePlatform({
    startMs: 1000,
    deviceClass: 'mobile',
    caps: { vibration: 'supported' },
  });
  const { frames, haptics } = phone;
  const context = new FakeAudioContext({ page: frames, ...o });
  const budget = createBudget(DEVICE_BUDGETS.desktop);
  const engine = new AudioEngine({
    createContext: () => context,
    budget,
    voices: { music: 2, sfx: 16, ui: 4 },
  });
  const audio = new FuryAudio(engine, phone, soundPageFiles(budget));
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
  return { phone, frames, context, engine, audio, haptics, cues };
}

function isCue(name: string): name is FuryCue {
  return Object.hasOwn(FURY_CUES.named, name);
}

function cueOf(name: string): FuryCue {
  if (isCue(name)) return name;
  throw new RangeError(`no named cue ${name}`);
}
