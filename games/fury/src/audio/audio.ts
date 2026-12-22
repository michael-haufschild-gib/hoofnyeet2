import { furyMediaPath } from '../media';
import type {
  AssetLoader,
  LoadReport,
  LoadPriority,
} from '../../../../packages/assets/src/index';
import type {
  AudioEngine,
  EngineContext,
  MixBuffer,
  Priority,
} from '../../../../packages/audio/src/index';
import {
  signal,
  type Scope,
  type Signal,
} from '../../../../packages/core/src/index';
import { TITLE_TRACK, TRACKS, type TrackId } from '../sim/chart/music';
import { AUDIO_IDS, type AudioId, BUTTON_POP, FURY_SOUNDS } from './ids';
import { FuryMenuSound, type FuryMix } from './menu';
import { FuryMusic } from './music';
import type { FurySfx } from './sfx';
import { WatchRecordings } from './watch';
import { openVibration, type PlaybackDevice } from './vibration';

/** A new cast can release its predecessor's recordings without dropping shared cues. */
type FuryGroup = `fury:effect:${AudioId}` | `fury:track:${TrackId}`;

function isTrack(id: AudioId): id is TrackId {
  return Object.hasOwn(TRACKS, id);
}

const LOOPS = AUDIO_IDS.filter(isTrack);
const RECORDINGS = new Map<AudioId, object>(
  AUDIO_IDS.map((id) => [id, { id }]),
);

// These takes start partway through a wave. Other attacks, including kicks,
// retain every sample. Repair once at decode so a crowded bus costs no more.
const CUT_STARTS = new Set<AudioId>([
  BUTTON_POP,
  'smacker',
  'cowchoir',
  'truffle-snort',
  'little-dribblers',
  'gobble-shot',
  'up-yours',
  'royal-flush',
  'fury-clincher',
  'stool-dragon',
]);

function smoothCut(id: AudioId, buffer: MixBuffer) {
  if (!CUT_STARTS.has(id)) return;
  // The kiss has a much quieter first cycle. Its cut still sticks out at 9 samples.
  const seconds = id === 'smacker' ? 0.000875 : 0.000375;
  const end = Math.min(buffer.length, Math.ceil(buffer.sampleRate * seconds));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const pcm = buffer.getChannelData(ch);
    if (!pcm[0]) continue;
    pcm[0] = 0;
    for (let i = 1; i < end; i++) {
      const t = i / end;
      pcm[i] = (pcm[i] ?? 0) * t * t * (3 - 2 * t);
    }
  }
}

function ownerOf(id: AudioId): FuryGroup {
  return isTrack(id) ? `fury:track:${id}` : `fury:effect:${id}`;
}

/** Why a sound's file did not arrive, for failures. */
function missing(report: LoadReport): string {
  const failure = report.failed[0];
  if (failure === undefined) return `Audio unavailable: load ${report.outcome}`;
  return `Audio unavailable: ${failure.url} ${failure.message} after ${failure.attempts} attempts`;
}

/**
 * Fury's sound on the host's audio engine, one per page: the sounds it
 * fetches and decodes into the engine's bank (where the host's cue planner
 * finds them), the mix the player chose, the phone's buzz and the music.
 * The host unlocks on each gesture. Menus can wake the same device after
 * the host suspended the fight.
 */
export class FuryAudio {
  readonly music: FuryMusic;
  readonly menu: FuryMenuSound;
  private readonly engine: AudioEngine<EngineContext>;
  /** Device feedback has its own preference and no connection to audio output. */
  readonly vibration: ReturnType<typeof openVibration>;
  /** Shared with the arena so files compete for one set of six download slots. */
  readonly files: AssetLoader;
  private readonly limit: number;
  private decoding = 0;
  private titleTransfer: Promise<unknown> | undefined;
  private readonly waiting: (() => void)[] = [];
  private readonly retiring = new Set<AudioId>();
  private readonly loading = new Map<AudioId, Promise<void>>();
  private readonly watch = new WatchRecordings();
  private readonly failed = new Map<AudioId, string>();
  private readonly work = new AbortController();
  private readonly effects = signal(true);
  private performance = 0;

  /** Sound on `engine`, timed by the page clock `frames` the host's run clock reads, buzzing through `haptics`. */
  constructor(
    engine: AudioEngine<EngineContext>,
    page: PlaybackDevice,
    files: AssetLoader,
  ) {
    this.files = files;
    this.limit = page.deviceClass === 'desktop' ? 4 : 2;
    this.engine = engine;
    this.vibration = openVibration(page);
    this.music = new FuryMusic(engine, page.frames);
    this.menu = new FuryMenuSound(engine, this.music, page.frames, (id) =>
      this.load([id]),
    );
    // Fast Refresh replays component cleanup while the host still plays
    // the same run. Its device owns both the clock and the decoded bank.
    if (engine.device.state === 'closed') this.dispose();
    else {
      const off = engine.device.on((state) => {
        this.menu.sync();
        if (state !== 'closed') return;
        off();
        this.dispose();
      });
    }
  }

  /** Settles once the engine has measured its mixer's delay, which a track's first beat allows for. */
  get measured(): Promise<unknown> {
    return this.engine.latency;
  }

  /** A preview can fetch once the button is ready and the song is off the network. */
  get previewReady() {
    return this.titleTransfer
      ? Promise.all([this.titleTransfer, this.loading.get(BUTTON_POP)])
      : this.titleReady;
  }

  /** The title recordings have finished decoding or reported a failure. */
  get titleReady() {
    return Promise.all([
      this.loading.get(TITLE_TRACK),
      this.loading.get(BUTTON_POP),
    ]);
  }

  /** A title needs only compressed bytes. A muted channel or resident sound needs no request. */
  previewPath(id: AudioId, mix: FuryMix) {
    if (
      this.work.signal.aborted ||
      this.loading.has(id) ||
      this.engine.sounds.buffer(id)
    )
      return null;
    if (!(isTrack(id) ? mix.music : mix.effects)) return null;
    return furyMediaPath(`/audio/${id}.mp3`);
  }

  /** The sounds whose last load failed, and why; a later load tries them again. */
  get failures(): ReadonlyMap<AudioId, string> {
    return this.failed;
  }

  /** A rehearsal can release its own pads on a local or cross-tab mute. */
  get effectsEnabled(): Signal<boolean> {
    return this.effects;
  }

  /** Mutes or restores the music and the effects. */
  setMix(mix: FuryMix): void {
    this.effects.set(mix.effects);
    const effects = mix.effects ? 'audible' : 'muted';
    this.music.setAudible(mix.music);
    this.engine.mute('sfx', effects);
    this.engine.mute('ui', effects);
    this.menu.setMix(mix);
  }

  /** Keep a rehearsal or live performance on a single device timestamp, without waking the title. */
  playEffects(
    notes: readonly {
      sound: FurySfx;
      delay: number;
      rate: number;
      gain: number;
      priority: Priority;
    }[],
  ) {
    const engine = this.engine;
    if (!this.effects.get() || this.work.signal.aborted)
      return engine.playGroup([]);
    const zero = engine.device.context?.currentTime ?? 0;
    const run = ++this.performance;
    return engine.playGroup(
      notes.map(({ delay, sound, rate, gain, priority }, index) => ({
        sound,
        rate,
        gain,
        priority,
        key: 'act:' + run + ':' + index,
        cue: 'act',
        bus: 'sfx',
        offsetS: 0,
        whenS: zero + delay,
      })),
      zero,
    );
  }

  /** Fetches and decodes the sounds not decoded or on their way yet; settles once all have, a failure kept in failures. */
  async load(ids: readonly AudioId[]): Promise<void> {
    if (this.work.signal.aborted) return;
    await Promise.all(ids.map((id) => this.fetch(id)));
  }

  /** Only a pending spectator ticket can be stopped before the opening is ready. */
  watchOpening(scope: Scope) {
    this.watch.open(scope, (id, phase) => {
      if (phase === 'network') this.loading.delete(id);
      else this.retire(id);
    });
  }

  /** Claim the title's files before its owner leaves. Muting changes gain, never the required set. */
  async prepareLevel(ids: readonly AudioId[]): Promise<void> {
    if (this.work.signal.aborted) return;
    const opening = this.watch.take();
    this.claimLevel(ids);
    // A fresh attempt may share the last reply of a previous, failed trip.
    const shared = ids.filter((id) => this.loading.has(id));
    const claim = (id: AudioId) => this.fetch(id, opening);
    await Promise.all(ids.map(claim));
    if (opening?.disposed || this.work.signal.aborted) return;
    const missed = shared.filter((id) => this.failed.has(id));
    if (missed.length) await Promise.all(missed.map(claim));
    // A browser with no Web Audio runs silently on the page clock.
    if (opening?.disposed || this.work.signal.aborted) return;
    for (const id of ids) {
      if (this.engine.sounds.buffer(id)) continue;
      throw new Error(this.failed.get(id) ?? 'Audio unavailable: ' + id);
    }
  }

  private claimLevel(ids: readonly AudioId[]) {
    this.menu.cancelPendingTheme();
    this.pin(ids.filter(isTrack));
    // A slow menu song can occupy one of the opening's six slots until well after Play.
    const theme = RECORDINGS.get(TITLE_TRACK);
    if (theme && this.retiring.has(TITLE_TRACK)) this.files.release(theme);
    const needed = new Set(ids);
    for (const id of FURY_SOUNDS) if (!needed.has(id)) this.retire(id);
  }

  /** Keep the next recording compressed on the perk screen without changing the current pins. */
  async reserve(id: AudioId): Promise<void> {
    if (this.work.signal.aborted) return;
    const owner = RECORDINGS.get(id);
    if (!owner) return;
    const recording = await this.recording(id, owner, 'prefetch');
    if (typeof recording === 'string' && !this.work.signal.aborted)
      this.failed.set(id, recording);
  }

  /** Drop idle loops even with room left in the bank. A fading source holds its own buffer. */
  pin(tracks: readonly TrackId[]): void {
    this.engine.sounds.pin(tracks);
    for (const id of LOOPS) {
      if (tracks.includes(id)) this.retiring.delete(id);
      else this.retire(id);
    }
  }

  private retire(id: AudioId) {
    if (this.loading.has(id)) this.retiring.add(id);
    else if (this.engine.sounds.buffer(id))
      this.engine.sounds.release(ownerOf(id));
  }

  /** Stops loading and lets go of every sound and the music's clock; the engine is the host's. */
  private dispose(): void {
    this.work.abort();
    this.vibration?.close();
    this.music.dispose();
    for (const [id, owner] of RECORDINGS) {
      this.files.release(owner);
      this.engine.sounds.release(ownerOf(id));
    }
  }

  private fetch(id: AudioId, opening?: Scope): Promise<void> {
    // Another consumer takes over the work, even if Stop precedes the reply.
    this.watch.keep(id, opening);
    this.retiring.delete(id);
    if (this.engine.sounds.buffer(id) !== null) return Promise.resolve();
    const known = this.loading.get(id);
    if (known !== undefined) return known;
    const signal = this.watch.start(id, opening);
    const done = this.decode(id, signal).then(
      (failure) => this.settle(id, failure, signal),
      (error: unknown) => this.settle(id, String(error), signal),
    );
    this.loading.set(id, done);
    return done;
  }

  private settle(id: AudioId, failure: string | null, signal?: AbortSignal) {
    if (signal?.aborted) return;
    this.watch.keep(id);
    this.loading.delete(id);
    if (id === TITLE_TRACK) this.titleTransfer = undefined;
    if (this.work.signal.aborted) return;
    if (this.retiring.delete(id)) this.engine.sounds.release(ownerOf(id));
    else if (failure !== null) {
      this.failed.set(id, failure);
      return;
    }
    this.failed.delete(id);
  }

  private async recording(
    id: AudioId,
    owner: object,
    priority: LoadPriority = isTrack(id) ? 'urgent' : 'normal',
    signal = this.work.signal,
  ) {
    const path = furyMediaPath(`/audio/${id}.mp3`);
    const options = { owner, signal, priority };
    let report = await this.files.loadFile(path, 'audio', options);
    // A return to the title between cancellation and settlement reclaims the pending promise.
    while (
      report.outcome === 'aborted' &&
      id === TITLE_TRACK &&
      !options.signal.aborted &&
      !this.retired(id, true)
    )
      report = await this.files.loadFile(path, 'audio', options);
    if (report.outcome !== 'loaded') return missing(report);
    return this.files.encoded(path) ?? missing(report);
  }

  /** Web Audio cannot cancel a decode, so check the destination on both sides of it. */
  private retired(id: AudioId, theme: boolean) {
    return this.retiring.has(id) || (theme && !this.menu.wantsTheme);
  }

  /** Downloads and decoder work have separate limits. A late song takes the next free slot. */
  private waitTurn(id: AudioId) {
    if (this.decoding < this.limit) {
      this.decoding++;
      return null;
    }
    return new Promise<void>((wake) => {
      if (isTrack(id)) this.waiting.unshift(wake);
      else this.waiting.push(wake);
    });
  }

  private async unpack(
    id: AudioId,
    bytes: Uint8Array<ArrayBuffer>,
    theme: boolean,
  ) {
    const turn = this.waitTurn(id);
    if (turn) await turn;
    try {
      if (this.work.signal.aborted || this.retired(id, theme)) return null;
      const decoded = await this.engine.sounds.decode(id, bytes, {
        group: ownerOf(id),
        use: isTrack(id) ? 'music' : 'effect',
      });
      if (decoded.ok) smoothCut(id, decoded.value);
      if (this.retired(id, theme)) this.retiring.add(id);
      return decoded;
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.decoding--;
    }
  }

  /** Keep successful arena MP3s for return visits. Bad recordings must be fetched again on Retry. */
  private async decode(
    id: AudioId,
    signal?: AbortSignal,
  ): Promise<string | null> {
    // A tooling preload may also ask for the theme without a title on screen.
    const theme = id === TITLE_TRACK && this.menu.wantsTheme;
    const owner = RECORDINGS.get(id);
    if (!owner) return 'Unknown recording: ' + id;
    const recording = this.recording(id, owner, undefined, signal);
    if (id === TITLE_TRACK) this.titleTransfer = recording;
    const bytes = await recording;
    if (signal?.aborted) return null;
    this.watch.received(id);
    let retain = false;
    try {
      if (typeof bytes === 'string') return bytes;
      const decoded = await this.unpack(id, bytes, theme);
      if (decoded && !decoded.ok) return decoded.error;
      // Quit can retire a song before its decode starts. Continue can use the download.
      retain = id !== TITLE_TRACK;
      return null;
    } finally {
      if (!retain) this.files.release(owner);
    }
  }
}
