import { planCue } from '../../../packages/audio/src/index';
import { stream, type Scope } from '../../../packages/core/src/index';
import {
  type Host,
  PresentationCadence,
} from '../../../packages/host/src/index';
import type { RenderHost } from '../../../packages/render/src/index';
import type { FuryAudio } from './audio/audio';
import { FURY_CUES } from './audio/cues';
import {
  billSounds,
  FOOTWORK_SOUNDS,
  startFootworkSound,
} from './audio/footwork';
import type { AudioId } from './audio/ids';
import { STEP } from './sim/tuning';
import { commandShow } from './sim/types/command';
import type { FootCode, FootPress, FootMark } from './sim/types/footwork';
import type { Side } from './sim/types/types';
import { FuryArt } from './view/art';
import {
  practicePictures,
  PRACTICE_PICTURES,
  type PracticeRig,
} from './view/footwork/drill';
import { bookTour, tourReady } from './view/footwork/performance';
import { prepareStuntPictures } from './view/footwork/pictures';
import { PracticeStage, type PracticeWindow } from './view/footwork/room';

function practiceSounds(clips: readonly AudioId[]) {
  return [...new Set<AudioId>(['kick', 'plush-swing', ...clips])];
}

/** The normal impact, swing and paid cues, even when the mixer is muted. */
export const PRACTICE_SOUNDS = practiceSounds(FOOTWORK_SOUNDS);

type Page = Pick<Host, 'platform' | 'render' | 'audio'>;
type Playback = {
  mark: FootMark;
  started: number;
  stop: () => void;
  done: () => void;
};

function rehearsalSet(earned?: number) {
  return earned === undefined
    ? { pictures: PRACTICE_PICTURES, sounds: PRACTICE_SOUNDS }
    : {
        pictures: practicePictures(earned),
        sounds: practiceSounds(billSounds(earned)),
      };
}

function drawable(render: Host['render']): render is RenderHost {
  return 'stage' in render && 'trackPicture' in render;
}

/** Only the open Moves book can retain a completed title set between drills. */
export class PracticePictures {
  private readonly scope: Scope;
  private readonly page: Page;
  private spare?: FuryArt;

  constructor(page: Page) {
    this.page = page;
    const scope = page.render.scope('page').child('moves');
    this.scope = scope;
    const clear = () => this.take()?.dispose();
    scope.onDispose(clear);
    scope.onDispose(page.render.on('lost', clear));
    scope.onDispose(
      page.platform.lifecycle.on((event) => {
        if (event === 'hidden' || event === 'pagehide') clear();
      }),
    );
  }

  /** The book releases a waiting set even when its current drill is still opening. */
  dispose() {
    this.scope.dispose();
  }

  /** A running room owns the set outright, including during context recovery. */
  take() {
    const art = this.spare;
    this.spare = undefined;
    return art;
  }

  /** Refuse a late return if the book or the page has already closed. */
  keep(art: FuryArt) {
    if (
      this.spare ||
      this.scope.disposed ||
      this.page.render.state !== 'ready' ||
      this.page.platform.lifecycle.visibility !== 'visible'
    )
      return false;
    this.spare = art;
    return true;
  }
}

/** The one page canvas, temporarily dressed for rehearsal. A paused fight keeps all its own assets. */
export class PracticeRoom {
  private readonly scope: Scope;
  private readonly host: Page;
  private readonly render: RenderHost;
  private readonly audio: FuryAudio;
  private readonly art: FuryArt;
  private readonly title: boolean;
  private readonly book?: PracticePictures;
  private readonly detach?: () => void;
  private readonly scene = new PracticeStage();
  private readonly pads = new Map<() => void, number>();
  private sequence = 0;
  private playing: Playback | null = null;
  private bounds: PracticeWindow | null = null;
  private last = 0;
  private rest = 0;
  private standing = false;
  private foreground = true;
  private stopFrame?: () => void;
  private readonly cadence?: PresentationCadence;
  private kicked = false;

  constructor(
    host: Page,
    audio: FuryAudio,
    borrow: FuryArt | null,
    book?: PracticePictures,
  ) {
    const { render } = host;
    if (!drawable(render)) throw new Error('Practice canvas unavailable');
    this.host = host;
    if (host.platform.deviceClass === 'mobile')
      this.cadence = new PresentationCadence();
    this.render = render;
    this.audio = audio;
    this.title = borrow === null;
    this.scope = render.scope(this.title ? 'page' : 'level').child('practice');
    this.book = this.title ? book : undefined;
    this.art =
      borrow ??
      this.book?.take() ??
      new FuryArt(
        audio.files,
        host.platform.deviceClass === 'mobile'
          ? render.uploads.stageOpening
          : render.trackPicture.bind(render),
      );
    if (this.title)
      this.detach = this.scope.onDispose(() => this.art.dispose());
    this.scope.onDispose(() => this.close());
    this.scope.onDispose(
      audio.effectsEnabled.subscribe((enabled) => {
        if (!enabled) this.releasePads();
      }),
    );
  }

  /** No network from a paused field. An interrupted title never attaches a half-built set. */
  async open(earned?: number) {
    const { pictures, sounds } = rehearsalSet(earned);
    const { scope, render, art, host } = this;
    if (this.title)
      await Promise.all([
        this.audio.load(sounds),
        bookTour(earned),
        prepareStuntPictures(pictures, (path) => art.load(path)),
      ]);
    if (scope.disposed) return false;
    if (!tourReady(earned) || !pictures.every((path) => art.ready(path)))
      throw new Error('Practice pictures unavailable');
    if (
      host.audio.device.state !== 'closed' &&
      !sounds.every((id) => host.audio.sounds.buffer(id))
    )
      throw new Error('Practice sound unavailable');
    this.scene.mount(art, render);
    this.last = host.platform.frames.now();
    scope.onDispose(
      host.platform.lifecycle.on((event) => {
        this.foreground =
          event !== 'blur' && event !== 'hidden' && event !== 'pagehide';
        if (this.foreground) this.wake();
        else this.interrupt();
      }),
    );
    scope.onDispose(render.on('lost', () => this.interrupt()));
    return true;
  }

  /** Fit the opening after layout or rotation. A medal can hold the last strike without a clock. */
  place(bounds: PracticeWindow, poster?: FootMark) {
    if (this.scope.disposed) return;
    const size = this.host.platform.viewport.get();
    if (this.title) this.render.resize(size);
    this.bounds = bounds;
    this.scene.resize(size.width, size.height);
    if (!this.playing) {
      if (poster) this.scene.show?.start(poster.code, poster.side, true);
      else this.scene.show?.stop();
    }
    const ms = this.host.platform.frames.now();
    this.draw(ms, this.playing ? undefined : poster);
  }

  /** Keep Buttercup in motion while a player reads the score between takes. */
  rehearse() {
    if (this.scope.disposed || this.host.platform.caps.motion === 'reduced')
      return undefined;
    this.standing = true;
    this.wake();
    return () => {
      this.standing = false;
      if (!this.playing) this.stop();
    };
  }

  private wake() {
    if (
      this.standing &&
      this.foreground &&
      this.host.platform.lifecycle.visibility === 'visible' &&
      this.render.state === 'ready'
    )
      this.animate();
  }

  /** Fire a real, already-loaded recording and the corresponding independent leg. */
  press(key: FootPress['key']) {
    if (this.scope.disposed || !this.scene.rig) return;
    if (this.playing) this.stop();
    const ms = this.host.platform.frames.now();
    const kick = key === 'L' || key === 'R';
    this.sound(this.scene.rig, !kick, ms);
    if (!kick) return;
    this.scene.rig.hit(key === 'L' ? -1 : 1, ms / 1000);
    this.kicked = true;
    this.rest = ms + 1150;
    this.animate();
  }

  /** Called only for a confirmed receipt or its Replay. The same act gets the whole opening. */
  perform(code: FootCode, side: Side, done: () => void) {
    if (!this.scene.show || !this.scene.rig || this.scope.disposed) return;
    this.stop();
    const started = this.host.platform.frames.now();
    const mark = { code, side };
    this.scene.show.start(mark.code, mark.side, true);
    this.playing = {
      mark,
      started,
      done,
      stop: startFootworkSound(this.audio, code, side),
    };
    this.draw(started);
    this.animate();
    // A new opener can already be sounding by the time its predecessor unmounts.
    return () => {
      if (this.playing?.mark === mark) this.stop();
    };
  }

  /** Stop this performance, leaving every run voice and the title loop with their original owners. */
  stop() {
    this.releasePads();
    if (this.playing) {
      this.playing.stop();
      this.scene.show?.stop();
    }
    this.playing = null;
    this.sleep();
  }

  private sleep() {
    this.stopFrame?.();
    this.stopFrame = undefined;
    this.cadence?.reset();
    this.kicked = false;
  }

  private interrupt() {
    const ended = this.playing?.done;
    this.stop();
    ended?.();
  }

  private animate() {
    this.stopFrame ??= this.host.platform.frames.onFrame((ms) => {
      if (this.scope.disposed) return;
      if (this.playing || ms < this.rest) return this.move(ms);
      if (!this.standing || ms - this.last >= 49.9) this.draw(ms);
      if (!this.standing) this.sleep();
    });
  }

  private move(ms: number) {
    const { cadence, playing } = this;
    const { frames, powerSaving } = this.host.platform;
    let force = this.kicked;
    this.kicked = false;
    if (!cadence || frames.holding) {
      cadence?.reset();
      return this.draw(ms);
    }
    let tail = false;
    if (playing) {
      // Match the fractional tick tolerance in ScoredShow.draw.
      for (const { tick } of commandShow(playing.mark.code).strikes) {
        const hit = playing.started + (tick - 1e-7) * STEP * 1000;
        tail = ms >= hit;
        force ||= tail && hit > this.last;
      }
    }
    const paint = cadence.due(ms, force, powerSaving?.get() ?? false);
    // Each act owns its own exit after the last strike. Keep completion on
    // the original callback even when the final pose can skip the GPU.
    if (paint || tail) this.draw(ms, undefined, paint);
  }

  /** Plan the original recorded hit through the same cue table and mixer limits. */
  private sound(rig: PracticeRig, special: boolean, time: number) {
    const engine = this.host.audio;
    const cue = special ? 'whiff' : 'kick-good';
    const n = ++this.sequence;
    const plan = planCue(
      FURY_CUES.named[cue],
      undefined,
      rig.state,
      {
        cue,
        key: 'practice:' + time + ':' + n,
        whenS: engine.device.context?.currentTime ?? 0,
      },
      stream(1, 'practice', n),
    );
    if (
      !plan ||
      !this.audio.effectsEnabled.get() ||
      engine.device.state !== 'running'
    )
      return;
    const clip = engine.sounds.buffer(plan.sound);
    if (!clip) return;
    // A long drill needs handles only for recordings still within their natural duration.
    for (const [stop, end] of this.pads)
      if (end <= plan.whenS) this.pads.delete(stop);
    this.pads.set(
      engine.playGroup([plan]),
      plan.whenS + clip.duration / plan.rate,
    );
  }

  private releasePads() {
    for (const stop of this.pads.keys()) stop();
    this.pads.clear();
  }

  private draw(ms: number, poster?: FootMark, paint = true) {
    const { bounds, scene, playing, render } = this;
    if (!bounds || render.state !== 'ready') return;
    const age = playing
      ? Math.max(0, (ms - playing.started) / 1000)
      : poster
        ? (commandShow(poster.code).ticks - 1) * STEP
        : 0;
    // Reflow a still at the same instant on both the stage and Buttercup's rig.
    const time = poster ? age : ms / 1000;
    const dt = poster
      ? 0
      : Math.max(0, Math.min(0.05, (ms - this.last) / 1000));
    if (!scene.draw(bounds, time, dt, playing?.mark ?? poster ?? null, age)) {
      this.interrupt();
      return;
    }
    this.last = ms;
    if (!paint) return;
    render.invalidate();
    // A paused pump runs first and skips clean frames. Present this pose on the same turn.
    render.render();
  }

  private close() {
    this.stop();
    this.scene.dispose();
    if (this.render.state === 'ready') this.render.invalidate();
  }

  /** Also released by the enclosing host lifetime on a failed opening or an interrupted run. */
  dispose() {
    const ready = !this.scope.disposed && this.scene.show !== undefined;
    if (ready && this.book?.keep(this.art)) this.detach?.();
    this.scope.dispose();
    if (ready && !this.title && this.render.state === 'ready')
      this.render.render();
  }
}
