import {
  type AudioEngine,
  type EngineContext,
  planMusic,
} from '../../../../packages/audio/src/index';
import {
  type FramePort,
  type GestureKind,
  type LifecyclePort,
  type SignalSource,
  signal,
} from '../../../../packages/core/src/index';
import { TITLE_TRACK } from '../sim/chart/music';
import { BUTTON_POP } from './ids';
import { FURY_TRACKS, type FuryMusic } from './music';

/** Which halves of the mix the player wants to hear. */
export interface FuryMix {
  music: boolean;
  effects: boolean;
}

/** Off is a player choice. Tap means the browser still needs a gesture. */
export type FuryMixerState = 'on' | 'off' | 'tap' | 'loading' | 'unavailable';

/** What the player can hear now. Never written into a save. */
export interface FuryPlayback {
  music: FuryMixerState;
  effects: FuryMixerState;
}

type Recording = typeof TITLE_TRACK | typeof BUTTON_POP;

/** Don't play a belated answer to a gesture that never unlocked the device. */
const CLICK_WINDOW_MS = 180;
const BUTTON_VOICES = 2;
const POP_RATE = 1.125;
/** Distinguish two buttons that became audible in the same audio quantum. */
const WAKE_GAP_S = 0.035;

/** Title music and the bubble pop on menu buttons share the fight's mixer and one device. */
export class FuryMenuSound {
  readonly status: SignalSource<FuryPlayback> = signal<FuryPlayback>(
    { music: 'loading', effects: 'loading' },
    (a, b) => a.music === b.music && a.effects === b.effects,
  );
  private readonly engine: AudioEngine<EngineContext>;
  private readonly music: FuryMusic;
  private readonly load: (id: Recording) => Promise<void>;
  private readonly loading = new Map<Recording, Promise<void>>();
  private readonly frames: FramePort;
  private title: LifecyclePort | null = null;
  private mix: FuryMix = { music: true, effects: true };
  private pendingTheme: 'unlock' | 'action' | null = null;
  private cancelFrame: (() => void) | null = null;
  private pause?: { life: LifecyclePort; check: () => void };
  private practising = false;
  private popEndS = 0;
  private serial = 0;
  private readonly pressesMs: number[] = [];
  private readonly pops: (() => void)[] = [];

  /** The page's preferences, clock and decoded bank survive a trip to the arena. */
  constructor(
    engine: AudioEngine<EngineContext>,
    music: FuryMusic,
    frames: FramePort,
    load: (id: Recording) => Promise<void>,
  ) {
    this.engine = engine;
    this.music = music;
    this.load = load;
    this.frames = frames;
  }

  /** Stay silent behind a hidden tab. A later Play gesture must never wait for resume(). */
  open(life: LifecyclePort) {
    this.title = life;
    this.pause?.check();
    this.preload(BUTTON_POP);
    this.prepareTheme();
    const stop = life.on((event) => {
      if (event === 'hidden' || event === 'pagehide') {
        this.pressesMs.length = 0;
        this.stayOnTitle();
        this.engine.hushTracks();
        this.engine.stop();
      } else if (event === 'visible' || event === 'restored') this.wake();
    });
    this.wake();
    return () => {
      stop();
      this.title = null;
      this.cancelPendingTheme();
      this.silence();
    };
  }

  /** A hidden tab may return to the same title. Playing a round or muting retires its outstanding request. */
  get wantsTheme() {
    return this.title !== null && this.mix.music;
  }

  /** Apply a local or cross-tab choice without turning a playback restriction into a mute. */
  setMix({ music, effects }: FuryMix) {
    const changed = this.mix.music !== music;
    this.mix = { music, effects };
    if (!effects) {
      this.clearPops();
      this.pause?.check();
    }
    if (!this.title) return;
    if (changed) {
      if (!music) this.silence('mute');
      this.prepareTheme();
    }
    this.sync();
  }

  /** The host unlocks in capture, before the click can say whether this is Play. */
  readonly gesture = (kind: GestureKind) => {
    if (!this.pendingTheme) return;
    this.pendingTheme = 'action';
    if (kind !== 'click' && kind !== 'keydown') return;
    if (this.cancelFrame) return;
    // A gesture off the buttons can still unlock music on the visible title.
    this.cancelFrame = this.frames.onFrame(() => this.stayOnTitle());
  };

  /** Play claims the loops before React tears down the title or plays the click. */
  cancelPendingTheme() {
    this.cancelFrame?.();
    this.cancelFrame = null;
    this.pendingTheme = null;
  }

  private stayOnTitle() {
    if (this.pendingTheme !== 'action') return;
    this.cancelPendingTheme();
    this.pendingTheme = 'unlock';
    this.sync();
  }

  /** Borrow the suspended fight's device for button sounds until this pause leaves. */
  duringPause(life: LifecyclePort, current: () => boolean) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      if (this.pause?.check !== check || this.title || !current()) return;
      if (this.practising) return;
      const ms = this.settlePause(life);
      if (ms > 0) timer = setTimeout(check, Math.ceil(ms));
    };
    this.pause = { life, check };
    const off = life.on(check);
    check();
    return () => {
      off();
      clearTimeout(timer);
      if (this.pause?.check === check) this.pause = undefined;
    };
  }

  /** The rehearsal owns its pad sounds while it covers a paused run. */
  duringPractice() {
    this.practising = true;
    this.pause?.check();
    return () => {
      this.practising = false;
      this.pause?.check();
    };
  }

  /** Return the time until the last click finishes, or zero if no check remains. */
  private settlePause(life: LifecyclePort) {
    const { device } = this.engine;
    // The host suspends on the first pause reason. A later hide must
    // still release a pop that woke the paused device.
    if (life.visibility === 'hidden') {
      this.clearPops();
      if (device.state === 'running' || device.resumePending)
        void device.suspend();
      return 0;
    }
    if (!this.rendering) return 0;
    const ms = this.popLeftMs();
    if (ms > 0) return ms;
    void device.suspend();
    return 0;
  }

  private clearPops() {
    this.pressesMs.length = 0;
    this.popEndS = 0;
    // A quick unmute must not bring back the second bounce of a previous click.
    for (const release of this.pops) release();
    this.pops.length = 0;
  }

  private popLeftMs() {
    const stamp = this.pressesMs.at(-1);
    const pending =
      stamp === undefined ? 0 : stamp + CLICK_WINDOW_MS - this.frames.now();
    const now = this.engine.device.context?.currentTime ?? 0;
    return Math.max(pending, (this.popEndS - now) * 1000);
  }

  /** Called from a DOM button click, after its action. The three fight pads live on the canvas. */
  press() {
    this.stayOnTitle();
    const { device } = this.engine;
    if (!this.mix.effects || device.state === 'closed') return;
    if (this.pause?.life.visibility === 'hidden') return;
    // WebKit may still be waking from Pause when Flee arrives.
    if (this.pressesMs.length === BUTTON_VOICES) this.pressesMs.shift();
    this.pressesMs.push(this.frames.now());
    if (device.state === 'suspended') {
      // Pause froze the whole context. Retire combat voices before waking the UI.
      this.music.hold();
      void device.resume();
    }
    this.playClick();
    this.pause?.check();
  }

  /** A device transition or a decode can be the last thing preventing either channel. */
  sync() {
    if (this.engine.device.state === 'closed') this.cancelPendingTheme();
    if (this.title?.visibility === 'visible') {
      if (this.pendingTheme === 'unlock' && this.rendering) {
        this.pendingTheme = null;
        this.preload(TITLE_TRACK);
      }
      const music = this.channel(TITLE_TRACK, this.mix.music);
      this.status.set({
        music: music === 'on' ? this.theme() : music,
        effects: this.channel(BUTTON_POP, this.mix.effects),
      });
    }
    this.playClick();
    this.pause?.check();
  }

  private wake() {
    if (this.title?.visibility !== 'visible') return;
    const { device } = this.engine;
    // The host's deliberate pause blocks even its gesture listener. Release it
    // on return to the title, including when both gains still belong at zero.
    if (
      device.state === 'suspended' ||
      (device.state !== 'running' && (this.mix.music || this.mix.effects))
    ) {
      void device.resume();
    }
    this.sync();
  }

  // The renderer can freeze before the browser delivers its statechange.
  private get rendering() {
    const { device } = this.engine;
    return device.state === 'running' && device.context?.state === 'running';
  }

  private silence(reason: 'change' | 'mute' = 'change') {
    if (!this.rendering) this.engine.stop();
    else if (reason === 'mute') this.engine.hushTracks();
    else this.engine.music(null);
  }

  private prepareTheme() {
    this.engine.sounds.pin(this.mix.music ? [TITLE_TRACK] : []);
    this.cancelPendingTheme();
    if (!this.mix.music) return;
    if (
      this.engine.device.state === 'locked' &&
      !this.engine.sounds.buffer(TITLE_TRACK) &&
      !this.loading.has(TITLE_TRACK)
    ) {
      this.pendingTheme = 'unlock';
      return;
    }
    this.preload(TITLE_TRACK);
  }

  private preload(id: Recording) {
    if (this.engine.device.state === 'closed') return;
    // Play retires a pending theme. Quit can reclaim the same request before it finishes.
    if (!this.loading.has(id) && this.engine.sounds.buffer(id)) return;
    const ready = this.load(id);
    this.loading.set(id, ready);
    void ready.then(() => {
      if (this.loading.get(id) !== ready) return;
      this.loading.delete(id);
      this.sync();
    });
  }

  private channel(id: Recording, enabled: boolean): FuryMixerState {
    if (!enabled) return 'off';
    const { device, sounds } = this.engine;
    if (device.state === 'closed') return 'unavailable';
    if (id === TITLE_TRACK && this.pendingTheme) return 'tap';
    const ready = sounds.buffer(id) !== null;
    if (!ready && !this.loading.has(id)) return 'unavailable';
    if (!this.rendering) return 'tap';
    return ready ? 'on' : 'loading';
  }

  private theme(): FuryMixerState {
    const recording = this.engine.sounds.buffer(TITLE_TRACK);
    if (!recording) return 'loading';
    const plan = planMusic(FURY_TRACKS[TITLE_TRACK], {
      rate: 1,
      zeroS: 0,
      nowS: 0,
      decodedS: recording.duration,
      device: () => this.engine.device.context?.currentTime ?? 0,
    });
    const result = this.engine.music({ ...plan, gain: 0.72 });
    return result === 'started' || result === 'scheduled' || result === 'kept'
      ? 'on'
      : 'unavailable';
  }

  private playClick() {
    if (this.pressesMs.length === 0) return;
    const { device, sounds } = this.engine;
    const clip = sounds.buffer(BUTTON_POP);
    if (!this.rendering || !clip) return;
    const now = this.frames.now();
    let whenS = device.context?.currentTime ?? 0;
    for (const stamp of this.pressesMs) {
      if (now - stamp > CLICK_WINDOW_MS) continue;
      this.pop(whenS);
      // Recheck the rendering clock at the deadline. Page time can outrun it.
      const start = Math.max(whenS, device.context?.currentTime ?? 0);
      this.popEndS = Math.max(this.popEndS, start + clip.duration / POP_RATE);
      whenS += WAKE_GAP_S;
    }
    this.pressesMs.length = 0;
  }

  private pop(whenS: number) {
    this.serial++;
    if (this.pops.length === BUTTON_VOICES) this.pops.shift()?.();
    const release = this.engine.playGroup([
      {
        cue: 'button',
        key: 'button:' + this.serial,
        bus: 'ui',
        sound: BUTTON_POP,
        whenS,
        offsetS: 0,
        gain: 0.59,
        rate: POP_RATE,
        priority: 3,
      },
    ]);
    this.pops.push(release);
  }
}
