import type { Signal } from '../../../packages/core/src/index';
import {
  prepareHost,
  type Host,
  type HostOptions,
  type PreparedHost,
  type Run,
  type RunStatus,
} from '../../../packages/host/src/index';
import type { Platform } from '../../../packages/platform/src/index';
import type { FuryTypes } from './game';
import { FuryAudio } from './audio/audio';
import { holdPlatform } from './debug';
import { FURY_CATALOG } from './media';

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
  /** Optional store presence. No player identifiers, inputs or account data. */
  readonly onActivity?:
    | ((
        page:
          | 'title'
          | 'play'
          | 'pause'
          | 'boss'
          | 'watch'
          | 'smash'
          | 'results',
        level: number,
      ) => void)
    | undefined;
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
  return new FuryAudio(host.audio, host.platform, host.loader);
}

/** Only a ready renderer can accept art or a run. The page handles terminal device failures. */
export function playingHost(active: Host | 'unsupported' | Error | null) {
  if (active === 'unsupported' || active instanceof Error) return null;
  return active;
}

/** Combat and Practice both need the same live canvas, even while its page is changing. */
export async function activateFury(host: PreparedHost) {
  const live = await host.activate();
  if (live === 'unsupported' || live.render.state === 'disposed')
    throw new Error('No active game renderer');
  return live;
}

type PageName = Parameters<NonNullable<FuryServices['onActivity']>>[0];

const stagePages: Record<FuryTypes['ui']['phase'], PageName> = {
  intro: 'play',
  wave: 'play',
  lull: 'play',
  boss: 'boss',
  clear: 'results',
  pick: 'results',
  travel: 'results',
  demolition: 'smash',
  dead: 'results',
};

function stageName(
  phase: FuryTypes['ui']['phase'],
  status: RunStatus,
  watch: boolean,
): PageName | undefined {
  if (status.kind === 'paused')
    return status.reasons.some((reason) => reason !== 'loading')
      ? 'pause'
      : undefined;
  if (status.kind !== 'running' && status.kind !== 'ended') return;
  if (watch) return 'watch';
  return status.kind === 'ended' ? 'results' : stagePages[phase];
}

/** Tell the desktop shell only when the activity or level number changes. */
export function followFuryActivity(
  run: Pick<Run<FuryTypes>, 'ui' | 'status'>,
  watch: boolean,
  show: NonNullable<FuryServices['onActivity']>,
) {
  let last: PageName | undefined;
  let level = 0;
  const update = () => {
    const ui = run.ui.get();
    if (!ui) return;
    const current = stageName(ui.phase, run.status.get(), watch);
    if (!current) return;
    // The workshop is a prize for the previous stop.
    const number = ui.state.stop + (ui.phase === 'demolition' ? 0 : 1);
    if (last === current && level === number) return;
    last = current;
    level = number;
    show(current, number);
  };
  const offPage = run.ui.subscribe(update);
  const offStatus = run.status.subscribe(update);
  update();
  return () => {
    offStatus();
    offPage();
  };
}
