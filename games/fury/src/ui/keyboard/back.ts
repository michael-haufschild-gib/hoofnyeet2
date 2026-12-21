import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import type { Run, RunStatus } from '../../../../../packages/host/src/index';
import type { FuryTypes, FuryUi } from '../../game';
import { KeyboardPage } from './context';

type Action = 'title' | (() => void);
type Report = 'again' | 'report' | null;

/** The newest mounted sheet owns Back. A repaint underneath must never take its place. */
export function furyBack() {
  const owners: (() => Action)[] = [];
  return {
    claim(read: () => Action) {
      owners.push(read);
      return () => {
        const index = owners.indexOf(read);
        if (index !== -1) owners.splice(index, 1);
      };
    },
    request(starting: boolean): 'handled' | 'title' {
      // Continue can commit a launch before React removes the title.
      if (starting) return 'handled';
      const action = owners.at(-1)?.();
      if (action === 'title') return 'title';
      action?.();
      return 'handled';
    },
  };
}

/** A single device subscription lives with its page, even across game restarts. */
export const BackPage = createContext<ReturnType<typeof furyBack> | null>(null);

type Controls = number | string | boolean;

/** Back and the controller change hands on commit, even when a dialog changes pages in place. */
export function useSystemBack(action: Action, controls?: Controls) {
  const page = useContext(BackPage);
  const input = useContext(KeyboardPage)?.input;
  const current = useRef(action);
  useLayoutEffect(() => input?.handoffPad(), [input, controls]);
  useLayoutEffect(() => {
    current.current = action;
  });
  useLayoutEffect(() => page?.claim(() => current.current), [page]);
}

/** Native cancel and the device use the same destination, including in a nested sheet. */
export function useFuryDialog(back: () => void, controls?: Controls) {
  useSystemBack(back, controls);
  const input = useContext(KeyboardPage)?.input;
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => {
      node?.close();
      // Closing a modal can uncover an already mounted owner.
      input?.handoffPad();
    };
  }, [input]);
  return dialog;
}

/** Loading and involuntary holds still need their own release or a genuine Resume gesture. */
export function arenaBack(
  status: RunStatus | null,
  phase: FuryUi['phase'] | undefined,
  stage: Report,
  conflict: boolean,
) {
  if (!phase) return null;
  if (conflict || (status?.kind === 'ended' && stage === 'report'))
    return 'quit';
  if (phase === 'dead' || phase === 'travel') return null;
  if (status?.kind === 'running') return 'pause';
  if (status?.kind !== 'paused') return null;
  const { reasons } = status;
  return reasons.length === 1 && reasons[0] === 'user' ? 'resume' : null;
}

// Keep one surface through every live wave and one retry button through the full report.
function arenaControls(
  status: RunStatus | null,
  ui: FuryUi | null,
  stage: Report,
  conflict: boolean,
) {
  if (conflict) return 'conflict';
  if (stage) return 'rematch';
  if (status?.kind === 'paused' && status.reasons.includes('loading'))
    return 'loading';
  if (status?.kind === 'running' && ui?.phase === 'pick')
    return ui.state.rerolls;
  return status?.kind;
}

/** The award borrows a manual pause and owns its release. Never toggle a changed run. */
export function useArenaBack(
  run: Run<FuryTypes>,
  status: RunStatus | null,
  stage: Report,
  conflict: boolean,
  quit: () => void,
  dismiss?: () => void,
) {
  useSystemBack(
    () => {
      if (run.status.get() !== status) return;
      const action = arenaBack(status, run.ui.get()?.phase, stage, conflict);
      if (action === 'quit') return quit();
      if (action === 'resume' && dismiss) return dismiss();
      if (action) run[action]();
    },
    arenaControls(status, run.ui.get(), stage, conflict),
  );
}
