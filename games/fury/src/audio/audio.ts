import {
  AssetLoader,
  defineCatalog,
  type LoadReport,
  webMedia,
} from '../../../../packages/assets/src/index';
import type {
  AudioEngine,
  EngineContext,
} from '../../../../packages/audio/src/index';
import type {
  FramePort,
  HapticsPort,
} from '../../../../packages/core/src/index';
import { TRACKS, type TrackId } from '../sim/chart/music';
import { furyMediaPath } from '../view/art';
import type { AudioId } from './ids';
import { FuryMenuSound, type FuryMix } from './menu';
import { FuryMusic } from './music';

/** The bank groups Fury's sounds are held for: no catalog names them, so no budget evicts the effects. */
type FuryGroup = 'fury:effects' | 'fury:music' | 'fury:title';

function isTrack(id: AudioId): id is TrackId {
  return Object.hasOwn(TRACKS, id);
}

function ownerOf(id: AudioId): FuryGroup {
  if (id === 'main') return 'fury:title';
  return isTrack(id) ? 'fury:music' : 'fury:effects';
}

/** Fury's sounds are files no catalog lists yet: the loader fetches them by path. */
const NO_SOUNDS = defineCatalog({
  images: {},
  sounds: {},
  fonts: {},
  groups: {},
  sizes: {},
});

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
  private readonly haptics: HapticsPort;
  private readonly files = new AssetLoader(NO_SOUNDS, webMedia());
  private readonly loading = new Map<AudioId, Promise<void>>();
  private readonly failed = new Map<AudioId, string>();
  private readonly work = new AbortController();
  private effects = true;

  /** Sound on `engine`, timed by the page clock `frames` the host's run clock reads, buzzing through `haptics`. */
  constructor(
    engine: AudioEngine<EngineContext>,
    page: {
      readonly frames: Pick<FramePort, 'now'>;
      readonly haptics: HapticsPort;
    },
  ) {
    this.engine = engine;
    this.haptics = page.haptics;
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

  /** The sounds whose last load failed, and why; a later load tries them again. */
  get failures(): ReadonlyMap<AudioId, string> {
    return this.failed;
  }

  /** Mutes or restores the music and the effects (the phone's buzz goes with them). */
  setMix(mix: FuryMix): void {
    this.effects = mix.effects;
    const effects = mix.effects ? 'audible' : 'muted';
    this.engine.mute('music', mix.music ? 'audible' : 'muted');
    this.engine.mute('sfx', effects);
    this.engine.mute('ui', effects);
    this.menu.setMix(mix);
  }

  /** Buzzes the phone for `pattern` ms (on, off, on…) while effects are on. */
  buzz(pattern: number | readonly number[]): void {
    if (this.effects) this.haptics.pulse(pattern);
  }

  /** Fetches and decodes the sounds not decoded or on their way yet; settles once all have, a failure kept in failures. */
  async load(ids: readonly AudioId[]): Promise<void> {
    if (this.work.signal.aborted) return;
    await Promise.all(ids.map((id) => this.fetch(id)));
  }

  /** Pin only the playing track and its immediate successor in the decoded bank. */
  pin(tracks: readonly TrackId[]): void {
    this.engine.sounds.pin(tracks);
  }

  /** Stops loading and lets go of every sound and the music's clock; the engine is the host's. */
  private dispose(): void {
    this.work.abort();
    this.music.dispose();
    this.engine.sounds.release('fury:effects');
    this.engine.sounds.release('fury:music');
    this.engine.sounds.release('fury:title');
  }

  private fetch(id: AudioId): Promise<void> {
    if (this.engine.sounds.buffer(id) !== null) return Promise.resolve();
    const known = this.loading.get(id);
    if (known !== undefined) return known;
    const done = this.decode(id).then(
      (failure) => {
        this.loading.delete(id);
        if (failure === null) this.failed.delete(id);
        else this.failed.set(id, failure);
      },
      (error: unknown) => {
        this.loading.delete(id);
        this.failed.set(id, String(error));
      },
    );
    this.loading.set(id, done);
    return done;
  }

  /**
   * The bytes of `id` decoded into the bank: null when they are, else why
   * not. The loader lets go of the file once the bank has decoded it.
   */
  private async decode(id: AudioId): Promise<string | null> {
    // A tooling preload may also ask for main without a title on screen.
    const theme = id === 'main' && this.menu.wantsTheme;
    const path = furyMediaPath(`/audio/${id}.mp3`);
    const owner = {};
    try {
      const fetched = await this.files.loadFile(path, 'audio', {
        owner,
        signal: this.work.signal,
      });
      const bytes = this.files.encoded(path);
      if (fetched.outcome !== 'loaded' || bytes === null)
        return missing(fetched);
      if (theme && !this.menu.wantsTheme) return null;
      const decoded = await this.engine.sounds.decode(id, bytes, {
        group: ownerOf(id),
        use: isTrack(id) ? 'music' : 'effect',
      });
      // Web Audio cannot cancel a decode already in progress. A late 45 s
      // theme must not outlive the title alongside two pinned game loops.
      if (theme && !this.menu.wantsTheme)
        this.engine.sounds.release('fury:title');
      return decoded.ok ? null : decoded.error;
    } finally {
      this.files.release(owner);
    }
  }
}
