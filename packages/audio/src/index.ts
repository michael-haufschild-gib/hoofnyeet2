/**
 * @kiln/audio: the audio device state machine, clock, cue planner and applier,
 * mixer, buffers and music (design §3.6). Layer 2 over @kiln/core and
 * @kiln/assets; never pixi.js, platform or render. The only package that
 * makes an AudioContext.
 *
 * - createAudioDevice, webAudioContext, AudioDevice, AudioState,
 *   DeviceContext: the page's one AudioContext and its states (locked,
 *   running, suspended, interrupted, closed), started by unlock() inside a
 *   gesture's handler, synchronously, before any await.
 * - createAudioClock, AudioClock, ClockSource: sim time as the player hears
 *   it, a ClockPort for the Runner. It reads the output timestamp or the
 *   reported latency, slews small corrections and steps large ones, and keeps
 *   sim time continuous when its source changes or the device restarts.
 * - planCue, CueRule, CueTable, AheadCue, CuePlace, VoicePlan, Bus, Duck,
 *   Priority, CUE_LOOKAHEAD_S: the pure cue planner, from a rule, an event,
 *   state and a seeded stream to a voice plan in context time.
 * - planMusic, musicLead, wrapLoop, MusicMeta, MusicTiming, MUSIC_CUE: the
 *   pure music planner, putting beat 1 at a sim time from the catalog's LAME
 *   delay and padding against the decoded length.
 * - AudioEngine, EngineContext, EngineOptions, EngineOutcome: the page's
 *   device, mixer, applier and decoded sounds, made once per page as
 *   `new AudioEngine({ createContext: webAudioContext, budget, voices })`.
 * - Applier, VoiceOutcome: voices held by key (idempotent, cancelled before
 *   they start, caps, retrigger gaps, priority steals with a 5 ms fade),
 *   over any MixContext, an OfflineAudioContext included.
 * - Mixer, BUS_LEVELS, Audibility, Ducking and the Mix* node shapes: buses
 *   into master, compressor and tanh limiter; mutes absolute, apart from the
 *   music duck, which the applier derives from every ducking voice it holds.
 *   chainLatency measures the delay of that chain on the page's engine, which
 *   the applier starts scheduled voices early by.
 * - SoundBank, SoundHold, SoundUse, DecodeContext: decoded buffers held for
 *   every group that decodes them and metered once on the budget's 'audio'
 *   line, music least recently used past its cap. Low-rate MP3s can keep
 *   their recorded rate. Effect buffers start with the recorded attack.
 *   Use each buffer's sampleRate for its frame counts.
 */

export {
  type AudioClock,
  type ClockSource,
  createAudioClock,
} from './clock.ts';
export {
  type AudioDevice,
  type AudioState,
  createAudioDevice,
  type DeviceContext,
  webAudioContext,
} from './device.ts';
export { Applier, type VoiceOutcome } from './applier.ts';
export {
  type DecodeContext,
  SoundBank,
  type SoundHold,
  type SoundUse,
} from './bank.ts';
export {
  AudioEngine,
  type EngineContext,
  type EngineOptions,
  type EngineOutcome,
} from './engine.ts';
export { chainLatency } from './latency.ts';
export {
  type Audibility,
  BUS_LEVELS,
  type Ducking,
  type MixBuffer,
  type MixCompressor,
  type MixContext,
  type MixGain,
  Mixer,
  type MixNode,
  type MixParam,
  type MixShaper,
  type MixSource,
} from './mixer.ts';
export {
  MUSIC_CUE,
  type MusicMeta,
  type MusicTiming,
  musicLead,
  planMusic,
  wrapLoop,
} from './music.ts';
export {
  type AheadCue,
  type Bus,
  CUE_LOOKAHEAD_S,
  type CuePlace,
  type CueRule,
  type CueTable,
  type Duck,
  planCue,
  type Priority,
  type VoicePlan,
} from './plan.ts';
