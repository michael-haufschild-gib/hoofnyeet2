import type { Signal } from '../../../packages/core/src/index';
import {
  prepareHost,
  type Host,
  type HostOptions,
  type PreparedHost,
} from '../../../packages/host/src/index';
import type { Platform } from '../../../packages/platform/src/index';
import { FuryAudio } from './audio/audio';
import { holdPlatform } from './debug';
import { FURY_CATALOG } from './media';
import { openingModules } from './modules';

/** DEV and e2e builds: the host's debug handle and checks are on. */
export const FURY_DEBUG =
  typeof import.meta.env !== 'undefined' &&
  (import.meta.env.DEV || import.meta.env.MODE === 'e2e');

/** The app owns device choice and the policy for speculative downloads. */
export interface FuryServices {
  readonly createPlatform: (container: HTMLElement) => Platform;
  readonly prefersReducedData: () => boolean;
  readonly prepareRenderer?: HostOptions['prepareRenderer'];
  /** Device output is temporary. A denied request never changes either saved switch. */
  readonly sound?: {
    readonly output: Signal<boolean>;
    readonly availability: Signal<'tap' | 'on' | 'unavailable'>;
    preference(wantsSound: boolean, manual: boolean): void;
  };
  /** Only an idle title may hand Back to the device. Unsubscribe when the page leaves. */
  readonly onSystemBack?: (listen: () => 'handled' | 'title') => () => void;
}

/** The slot takes ownership of the platform only after its gesture listener is armed. */
export async function createFuryHost(
  container: HTMLElement,
  create: FuryServices['createPlatform'],
  prepareRenderer: FuryServices['prepareRenderer'],
  held: boolean,
  audioOutput?: Signal<boolean>,
) {
  const page = create(container);
  let host: PreparedHost | undefined;
  try {
    host = prepareHost(container, held ? holdPlatform(page) : page, {
      prepareRenderer,
      audioOutput,
      debug: FURY_DEBUG,
      catalog: FURY_CATALOG,
    });
    return host;
  } finally {
    if (!host) page.dispose();
  }
}

/** The title can use its one audio engine without making a renderer to decode pictures. */
export function furyAudio(host: PreparedHost) {
  return new FuryAudio(host.audio, host.platform, () =>
    playingHost(host.current.get())?.render.uploads.beforeBitmap?.(),
  );
}

/** Only a ready renderer can accept art or a run. The page handles terminal device failures. */
export function playingHost(active: Host | 'unsupported' | Error | null) {
  if (active === 'unsupported' || active instanceof Error) return null;
  return active;
}

let game: typeof import('./game') | undefined;

/** The first selection can atomically claim a prepared title preview, including in-flight pictures. */
export function preparedFight(host: PreparedHost) {
  const live = playingHost(host.current.get());
  return live && game ? { live, game } : null;
}

/** Combat and Practice both need the same live canvas, even while its page is changing. */
export async function activateFury(host: PreparedHost) {
  const live = await host.activate();
  if (live === 'unsupported' || live.render.state === 'disposed')
    throw new Error('No active game renderer');
  return live;
}

/** Start the render and fight code together. A missed import leaves the selected level retryable. */
export async function loadFight(host: PreparedHost) {
  const [live, battle] = await openingModules(
    activateFury(host),
    import('./game'),
  );
  game = battle;
  return { live, game: battle };
}
