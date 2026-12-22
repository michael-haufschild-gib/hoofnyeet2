import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useFuryDialog } from '../keyboard/back';
import type { PreparedHost } from '../../../../../packages/host/src/index';
import { GameViewport } from '../../../../../packages/react/src/index';
import { FOOTWORK_BILL } from '../../content/footwork';
import { bindPracticePad } from '../../input';
import type { FootFigure } from '../../sim/footwork';
import type { PracticeRoom } from '../../practice';
import { usePracticeMouse } from '../keyboard/practice-mouse';
import { useLoadRetry } from '../fury-crash';
import { MenuButton } from '../paper/button';
import { CountStrip, PracticePads } from './pads';
import { useRehearsal } from './rehearse';
import { earnedSide, type PracticeTurn } from './rehearsal';
import { drillCue } from './receipt';
import { usePracticeRoom, type PracticeVenue } from './use-practice-room';

interface RoomProps extends PracticeVenue {
  figure: FootFigure;
  onBack: () => void;
}

type Trial = ReturnType<typeof useRehearsal>;

function Doors({
  host,
  status,
  retry,
  back,
}: {
  host: PreparedHost;
  status: string;
  retry: () => void;
  back: () => void;
}) {
  const { offline, label, button } = useLoadRetry(
    status === 'reload' ? host : null,
    retry,
  );
  const failure = offline
    ? 'Still offline? Check your connection.'
    : 'The ring couldn’t open.';
  return (
    <div className="fury-practice-doors">
      <h2>Practice</h2>
      <output>{status === 'loading' ? 'Setting up the ring…' : failure}</output>
      {(status === 'failed' || status === 'reload') && (
        <MenuButton {...button}>{label}</MenuButton>
      )}
      <MenuButton className="fury-back" onClick={back}>
        Back
      </MenuButton>
    </div>
  );
}

interface FloorProps {
  room: PracticeRoom;
  host: PreparedHost;
  show: PracticeTurn | null;
  end: (take: PracticeTurn) => void;
  figure: FootFigure;
  trial: Trial;
  back: () => void;
}

function Floor({ room, host, show, end, figure, trial, back }: FloorProps) {
  const windowRef = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const { round } = trial;
  const cue = drillCue(figure, round);
  useLayoutEffect(() => title.current?.focus({ preventScroll: true }), []);
  useLayoutEffect(() => {
    const fit = () => {
      const box = windowRef.current?.getBoundingClientRect();
      if (box) room.place(box);
    };
    if (!show) fit();
    const off = host.platform.viewport.subscribe(fit);
    const stop = show
      ? room.perform(figure.code, figure.side, () => end(show))
      : room.rehearse();
    return () => {
      off();
      stop?.();
    };
  }, [host, room, figure, show, end]);
  return (
    <div className="fury-practice-take">
      <header>
        <h2 ref={title} tabIndex={-1}>
          {FOOTWORK_BILL[figure.code].name}
        </h2>
        <MenuButton className="fury-back" onClick={back}>
          Back
        </MenuButton>
      </header>
      <div
        ref={windowRef}
        className="fury-practice-window"
        data-playing={show !== null}
        aria-hidden="true"
      />
      <CountStrip figure={figure} round={round} cue={cue} />
      <PracticePads trial={trial} cue={cue} />
    </div>
  );
}

function usePad(
  dialog: RefObject<HTMLDialogElement | null>,
  trial: Trial,
  ready: boolean,
) {
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node || !ready) return undefined;
    return bindPracticePad(node, (key, phase, contact, atMs) => {
      if (phase === 'down') trial.down(contact, key, atMs, 'pad');
      else if (phase === 'cancel') trial.cancel(contact);
      else trial.up(contact);
    });
  }, [dialog, trial, ready]);
}

/** A single drill owns the dialog and keeps its four inputs live through every verdict. */
export function PracticeFloor(props: RoomProps) {
  const { host, art, figure, onBack } = props;
  const { menu } = props.audio;
  useLayoutEffect(() => menu.duringPractice(), [menu]);
  const { room, retry } = usePracticeRoom(props);
  const session = typeof room === 'string' ? null : room;
  const trial = useRehearsal(host.platform, figure, session);
  // Recreating the canvas must not replay an already completed act.
  const [finished, end] = useState<PracticeTurn | null>(null);
  const { round } = trial;
  const show =
    earnedSide(figure, round) !== null && finished !== round ? round : null;
  const dialog = useFuryDialog(
    onBack,
    typeof room === 'string' ? room : 'ready',
  );
  const mouse = usePracticeMouse(dialog, trial, session !== null);
  usePad(dialog, trial, session !== null);
  return (
    <dialog
      ref={dialog}
      className="fury-moves fury-studio"
      aria-label="Practice"
      data-kiln-arrows=""
      onCancel={(event) => {
        event.preventDefault();
        onBack();
      }}
      onKeyDown={session ? trial.onKeyDown : undefined}
      onKeyUp={trial.onKeyUp}
      {...mouse}
    >
      {art === null && <GameViewport host={host} className="fury-canvas" />}
      {typeof room === 'string' ? (
        <Doors
          key={room}
          host={host}
          status={room}
          retry={retry}
          back={onBack}
        />
      ) : (
        <Floor
          room={room}
          host={host}
          show={show}
          end={end}
          figure={figure}
          trial={trial}
          back={onBack}
        />
      )}
    </dialog>
  );
}
