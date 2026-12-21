import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  PreparedHost,
  Run,
  RunStatus,
} from '../../../../../packages/host/src/index';
import { FOOTWORK_BILL } from '../../content/footwork';
import type { FuryKit, FuryTypes, FuryUi } from '../../game';
import { FOOTWORK, type FootFigure } from '../../sim/footwork';
import { awardAfter } from '../../sim/types/lessons';
import { MenuButton } from '../paper/button';
import { NewMove } from './new-move';
import { ShoeSeal } from './seal';
import './unlock.css';

interface StampProps {
  page: number;
  figure: FootFigure;
}

function Ticket({
  page,
  figure,
  open,
  restore,
}: StampProps & { open: () => void; restore: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (restore) ref.current?.focus({ preventScroll: true });
  }, [restore]);
  const name = FOOTWORK_BILL[figure.code].name;
  return (
    <MenuButton
      ref={ref}
      className="fury-unlock"
      aria-haspopup="dialog"
      aria-label={'New POWER ' + page + ' · ' + name + ' · Details'}
      onClick={open}
    >
      <ShoeSeal page={page} />
      <span className="fury-teaser">
        <small>New POWER</small>
        <strong>{name}</strong>
      </span>
      <span className="fury-peel-tab">
        Details <b>›</b>
      </span>
    </MenuButton>
  );
}

interface DropProps {
  host: PreparedHost;
  run: Run<FuryTypes>;
  kit: Pick<FuryKit, 'art' | 'audio'>;
  status: RunStatus | null;
  ui: FuryUi | null;
}

function stillAvailable(run: Run<FuryTypes>, stop: number) {
  // A late finger-up can land just as the next venue enters.
  const live = run.ui.get();
  return (
    live?.verdict &&
    live.state.stop === stop &&
    run.status.get().kind === 'running'
  );
}

function useAwardPage(ui: FuryUi | null) {
  const stop = ui?.state.stop ?? -1;
  const seed = ui?.state.seed ?? 0;
  const show = ui?.verdict;
  return useMemo(
    () => (show ? awardAfter({ seed, stop }) : 0),
    [seed, stop, show],
  );
}

/** A verdict may pass unclaimed at full speed. Only opening the ticket borrows a pause. */
export function useNewMove({ host, run, kit, status, ui }: DropProps) {
  const [reading, read] = useState(0);
  const [closed, close] = useState<{ page: number; phase: FuryUi['phase'] }>();
  const page = useAwardPage(ui);
  const figure = FOOTWORK[page - 1];
  const visible = status?.kind === 'paused' && reading === page;
  if (!figure || !ui) return {};
  const stop = ui.state.stop;
  const open = () => {
    if (!stillAvailable(run, stop)) return;
    read(page);
    run.pause();
  };
  const back = () => {
    read(0);
    close({ page, phase: ui.phase });
    run.resume();
  };
  return {
    dismiss: visible ? back : undefined,
    card: visible ? (
      <NewMove
        stop={stop + 1}
        host={host}
        kit={kit}
        page={page}
        figure={figure}
        back={back}
      />
    ) : null,
    ticket: (
      <Ticket
        page={page}
        figure={figure}
        open={open}
        restore={closed?.page === page && closed.phase === ui.phase}
      />
    ),
  };
}
