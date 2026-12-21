import type { ReactNode } from 'react';
import {
  extendKiln,
  type PreparedHost,
  kilnBoot,
  type Run,
  type RunStatus,
} from '../../../../packages/host/src/index';
import { GameViewport, useSignal } from '../../../../packages/react/src/index';
import { furyDebug } from '../debug';
import { FURY_DEBUG } from '../launch';
import type { FuryKit, FuryTypes } from '../game';
import type { FuryPrints } from '../prints';
import type { FuryState } from '../sim/types/types';
import type { FuryPlan } from './selection';
import { PadDescription } from './keyboard/description';
import { PaperPicture, paperSheets } from './paper/pictures';
import { FuryLoading, type LoadingTicket } from './paper/loading';

// A retried dynamic import can skip a failed stylesheet. Load the overlays with the shell.
import './moves/power-reel.css';
import './moves/new-move.css';
import './moves/unlock.css';
import './paper/pause.css';
import './paper/gum.css';
import './matinee/buffet.css';
import './cameos/curtain.css';
import './paper/wallet.css';
import './paper/prizes.css';
import './paper/tickets.css';
import './paper/splits.css';
import './cameos/casket.css';
import './paper/coroner.css';
import './paper/results.css';

/** Read from window.__kilnBoot, DEV and e2e only: how the page plays its runs. */
export interface FuryBoot {
  /** Replaces the seed the title picked. */
  seed?: number;
  /** Holds the page's frames for seekTick instead of running them. */
  hold?: boolean;
}

/** The boot request of a DEV or e2e page; none in production. */
export function readBoot(): FuryBoot {
  if (!FURY_DEBUG) return {};
  const boot = kilnBoot();
  if (typeof boot !== 'object' || boot === null) return {};
  const seed: unknown = Reflect.get(boot, 'seed');
  const hold = Reflect.get(boot, 'hold') === true;
  return typeof seed === 'number' ? { seed, hold } : { hold };
}

/** DEV and e2e: Fury's part of window.__kiln, which the host has just set for `run`. */
export function shareRun(
  host: PreparedHost,
  run: Run<FuryTypes>,
  kit: FuryKit,
) {
  if (!FURY_DEBUG) return;
  extendKiln((handle) => furyDebug(handle, run, kit, host.platform.frames));
}

/** A live game and the load that holds its next fight at the checkpoint. */
export interface FuryMatch {
  Screens: (props: RunScreenProps) => ReactNode;
  run: Run<FuryTypes>;
  replacing?: FuryPlan['replacing'];
  picture: FuryPrints['get'];
  kit: Pick<FuryKit, 'art' | 'audio' | 'covered' | 'parked'>;
  onward: (state: FuryState, mark: () => void) => Promise<unknown>;
}

interface ArenaProps {
  host: PreparedHost;
  /** The run on screen; null while its level loads. */
  match: FuryMatch | null;
  ticket: LoadingTicket;
  free: boolean;
  /** From the results: the level that killed the pony, once more. */
  onAgain: (state: FuryState) => void;
  /** From the pause menu: the level being played, from its start. */
  onRestart: (state: FuryState) => void;
  /** To the title. */
  onQuit: () => void;
}

/** The fight bundle supplies these panels only after its run has started. */
export type RunScreenProps = ArenaProps & {
  match: FuryMatch;
  status: RunStatus | null;
};

/** The playfield: the page's canvas, taking the pads’ presses, and the screens over it. */
export function FuryArena(props: ArenaProps) {
  const { match } = props;
  const status = useSignal(match?.run.status ?? null);
  return (
    <section
      className="fury-arena"
      style={match ? paperSheets(match.picture) : undefined}
      aria-label="Arena"
      aria-describedby="fury-pads"
    >
      <PadDescription run={match?.run ?? null} />
      <GameViewport host={props.host} className="fury-canvas" />
      {match === null ||
      status?.kind === 'loading' ||
      status?.kind === 'booting' ? (
        <FuryLoading ticket={props.ticket} />
      ) : (
        <PaperPicture value={match.picture}>
          <match.Screens {...props} match={match} status={status} />
        </PaperPicture>
      )}
    </section>
  );
}
