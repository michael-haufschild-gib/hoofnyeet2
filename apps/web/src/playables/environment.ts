import {
  createScope,
  signal,
  type LifecyclePort,
  type Scope,
  type Visibility,
} from '@kiln/core';
import type { FuryServices } from '@game/fury';

type Unsubscribe = () => void;

/** The page is hosted by Playables. All long-lived callbacks belong to that page, outside game retries. */
export type PlayablesSdk = {
  readonly IN_PLAYABLES_ENV: boolean;
  readonly system: {
    isAudioEnabled(): boolean;
    onAudioEnabledChange(handler: (enabled: boolean) => void): Unsubscribe;
    onPause(handler: () => void): Unsubscribe;
    onResume(handler: () => void): Unsubscribe;
  };
  readonly game: {
    firstFrameReady(): void;
    gameReady(): void;
    loadData(): Promise<string>;
    saveData(text: string): Promise<void>;
  };
};

function whenVisible(
  lifecycle: LifecyclePort,
  waiting: Set<() => void>,
  closed: () => boolean,
) {
  const blocked = () => closed() || lifecycle.visibility === 'hidden';
  function resume() {
    if (closed()) throw new Error('Player closed');
    return new Promise<void>((wake) => waiting.add(wake));
  }
  return async function active<T>(
    request: () => T | Promise<T>,
    finalSave = false,
  ): Promise<T> {
    if (!finalSave) while (blocked()) await resume();
    try {
      return await request();
    } finally {
      // A pending profile or import can finish under an ad. No UI or subsequent write may start there.
      while (blocked()) await resume();
    }
  };
}

function interruptions() {
  const stage = signal<Visibility>('visible');
  const lifecycle: LifecyclePort = {
    get visibility() {
      return stage.get();
    },
    on: (listen) => stage.subscribe(listen),
  };
  let closed = false;
  const waiting = new Set<() => void>();
  function show(next: Visibility) {
    if (closed) return;
    stage.set(next);
    if (next === 'visible') release();
  }
  function release() {
    for (const wake of waiting) wake();
    waiting.clear();
  }
  function close() {
    closed = true;
    release();
  }
  const active = whenVisible(lifecycle, waiting, () => closed);
  return { lifecycle, show, active, close };
}

function access(system: PlayablesSdk['system'], life: LifecyclePort) {
  const output = signal(false);
  const availability = signal<'on' | 'tap' | 'unavailable'>('unavailable');
  let enabled = false;
  const sync = () => {
    const audible = enabled && life.visibility === 'visible';
    output.set(audible);
    availability.set(audible ? 'on' : 'unavailable');
  };
  const receive = (on: boolean) => {
    enabled = on;
    sync();
  };
  const read = () => receive(system.isAudioEnabled());
  // A device change never mutates the player's two independent preferences.
  const sound: NonNullable<FuryServices['sound']> = {
    output,
    availability,
    preference: sync,
  };
  return { sound, sync, receive, read };
}

// Never retry a cloud write on a timer. Only an unanswered opening read
// returns the choice to the player, after twelve uninterrupted seconds.
function loadProfile(
  game: PlayablesSdk['game'],
  life: LifecyclePort,
  scope: Scope,
) {
  const request = scope.child('Save read');
  return new Promise<string>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      if (life.visibility === 'visible')
        timer = setTimeout(
          () => reject(new Error('Save still unavailable')),
          12000,
        );
    };
    request.onDispose(() => clearTimeout(timer));
    request.onDispose(life.on(arm));
    request.onDispose(() => reject(new Error('Player closed')));
    arm();
    void game.loadData().then(resolve, reject);
  }).finally(() => request.dispose());
}

function readiness(
  game: PlayablesSdk['game'],
  lifecycle: LifecyclePort,
  scope: Scope,
) {
  let mounted = false;
  let reported = false;
  let entered = false;
  let ready = false;
  function announce() {
    if (!mounted || scope.disposed || lifecycle.visibility === 'hidden') return;
    if (!entered) {
      entered = true;
      game.firstFrameReady();
    }
    if (ready && lifecycle.visibility === 'visible' && !reported) {
      reported = true;
      game.gameReady();
    }
  }
  const interactive = () => {
    ready = true;
    announce();
  };
  return {
    mount() {
      mounted = true;
      announce();
    },
    announce,
    interactive,
  };
}

/** Subscribe before the first load. SDK silence wins over any local sound setting. */
export function connectPlayables(sdk: PlayablesSdk) {
  if (!sdk.IN_PLAYABLES_ENV)
    throw new Error('Open this edition in YouTube Playables.');
  const { game, system } = sdk;
  const scope = createScope('Playables');
  const stage = interruptions();
  const { lifecycle, active } = stage;
  const audio = access(system, lifecycle);
  const report = readiness(game, lifecycle, scope);
  try {
    scope.onDispose(stage.close);
    scope.onDispose(() => audio.receive(false));
    scope.onDispose(lifecycle.on(audio.sync));
    // YouTube may evict the player as soon as onPause returns. Only
    // the host's synchronous checkpoint gets that last save window.
    let saving = false;
    scope.onDispose(
      system.onPause(() => {
        if (lifecycle.visibility === 'hidden' || scope.disposed) return;
        saving = true;
        try {
          stage.show('hidden');
        } finally {
          saving = false;
        }
      }),
    );
    scope.onDispose(
      system.onResume(() => {
        audio.read();
        stage.show('visible');
        report.announce();
      }),
    );
    scope.onDispose(system.onAudioEnabledChange(audio.receive));
    if (lifecycle.visibility === 'visible') audio.read();
    report.mount();
    return {
      lifecycle,
      active: <T>(request: () => T | Promise<T>) => active(request),
      sound: audio.sound,
      interactive: report.interactive,
      cloud: {
        get finalCheckpoint() {
          return saving;
        },
        loadData: () => active(() => loadProfile(game, lifecycle, scope)),
        saveData: (text: string) =>
          active(
            () => game.saveData(text),
            saving &&
              !scope.disposed &&
              new TextEncoder().encode(text).byteLength <= 64 * 1024,
          ),
      },
      close: () => scope.dispose(),
    };
  } catch (error) {
    scope.dispose();
    throw error;
  }
}
