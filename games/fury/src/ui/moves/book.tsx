import { useLayoutEffect, useRef, useState } from 'react';
import type { PreparedHost } from '../../../../../packages/host/src/index';
import type { PracticePictures } from '../../practice';
import type { FuryAudio } from '../../audio/audio';
import { FOOTWORK_BILL, FOOTWORK_FAMILIES } from '../../content/footwork';
import { FOOTWORK, type FootFigure } from '../../sim/footwork';
import { STEP } from '../../sim/tuning';
import { commandShow } from '../../sim/types/command';
import { commandRestTicks, FOOT_ENDS } from '../../sim/types/footwork';
import type { FuryKit } from '../../game';
import { MenuButton } from '../paper/button';
import { moveTargets } from './rehearsal';
import { CountStrip, MoveTiming } from './pads';
import { useRehearsal } from './rehearse';
import { PracticeFloor } from './studio';
import type { coverGuide } from './cover';
import { BOOK_HINTS } from './receipt';
import './book.css';
import './practice.css';
import './studio.css';

interface GuideProps {
  cover?: ReturnType<typeof coverGuide>;
}

interface BookProps extends GuideProps {
  stop: number;
  earned: number;
  rehearsalAt?: number;
  host: PreparedHost;
  audio: FuryAudio;
  art: FuryKit['art'] | null;
  onBack: () => void;
}

function numberAt(index: number) {
  return String(index + 1).padStart(2, '0');
}

function Cover({ cover, at }: GuideProps & { at: number }) {
  const note = cover?.rows[at];
  return note ? (
    <em className="fury-move-cover" data-cover={note.kind}>
      {note.label}
    </em>
  ) : null;
}

function printRange(index: number, earned: number) {
  const last = Math.min(index + FOOT_ENDS.length, earned) - 1;
  return last > index
    ? numberAt(index) + '–' + numberAt(last)
    : numberAt(index);
}

function Contents({
  cover,
  earned,
  at,
  select,
}: GuideProps & {
  at: number;
  earned: number;
  select: (move: number) => void;
}) {
  const current = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => current.current?.focus(), []);
  return (
    <ol className="fury-move-index" aria-label="All moves">
      {FOOTWORK.slice(0, earned).map((figure, index) => {
        const { name, payoff } = FOOTWORK_BILL[figure.code];
        return (
          <li key={figure.code}>
            {index % FOOT_ENDS.length === 0 && (
              <h3>
                {FOOTWORK_FAMILIES[figure.opening]}
                <span>{printRange(index, earned)}</span>
              </h3>
            )}
            <MenuButton
              ref={index === at ? current : undefined}
              aria-current={index === at ? 'true' : undefined}
              onClick={() => select(index)}
            >
              <b>{numberAt(index)}</b>
              <span>{name}</span>
              <small>{payoff}</small>
              <Cover cover={cover} at={index} />
            </MenuButton>
          </li>
        );
      })}
    </ol>
  );
}

function Headline({
  cover,
  at,
  figure,
  change,
}: GuideProps & {
  at: number;
  figure: FootFigure;
  change: ((by: number) => void) | undefined;
}) {
  const { name, payoff } = FOOTWORK_BILL[figure.code];
  const { tier } = commandShow(figure.code);
  const targets = moveTargets(figure);
  return (
    <div className="fury-move-heading">
      {change && (
        <MenuButton aria-label="Previous move" onClick={() => change(-1)}>
          ‹
        </MenuButton>
      )}
      <div>
        <h3>{name}</h3>
        <p>{payoff}</p>
        <small>
          <span>
            {figure.beginner ? 'Beginner' : 'Tier ' + tier} · {figure.count}{' '}
            taps
          </span>
          <strong aria-hidden="true">{targets.label}</strong>
          <span className="fury-sr">{targets.spoken}</span>
          <Cover cover={cover} at={at} />
        </small>
      </div>
      {change && (
        <MenuButton aria-label="Next move" onClick={() => change(1)}>
          ›
        </MenuButton>
      )}
    </div>
  );
}

interface CardProps extends GuideProps {
  stop: number;
  earned: number;
  host: PreparedHost;
  figure: FootFigure;
  at: number;
  onBack: () => void;
  practise: () => void;
  select: (to: number) => void;
}

function BookHeading({
  back,
  browse,
  browseAll,
  at,
  earned,
}: {
  back: () => void;
  browse: boolean;
  browseAll: () => void;
  at: number;
  earned: number;
}) {
  return (
    <header>
      <MenuButton className="fury-back" onClick={back}>
        Back
      </MenuButton>
      <h2>
        Moves{' '}
        <small>
          {numberAt(at)}/{earned}
        </small>
      </h2>
      {browse ? (
        <small>
          {earned === FOOTWORK.length ? '10 families' : earned + ' learned'}
        </small>
      ) : earned > 1 ? (
        <MenuButton onClick={browseAll}>All {earned}</MenuButton>
      ) : (
        <small>First move</small>
      )}
    </header>
  );
}

function BookCard(props: CardProps) {
  const { host, cover, figure, at, onBack, practise, select, earned } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const [browse, open] = useState(false);
  const trial = useRehearsal(host.platform, figure, null);
  const back = browse ? () => open(false) : onBack;
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  useLayoutEffect(() => {
    if (!browse) play.current?.focus({ preventScroll: true });
  }, [browse]);
  const choose = (index: number) => {
    trial.reset();
    select((index + earned) % earned);
    open(false);
  };
  const browseAll = () => {
    trial.reset();
    open(true);
  };
  return (
    <dialog
      className="fury-moves"
      aria-label="Moves"
      ref={dialog}
      data-kiln-arrows=""
      onCancel={(event) => {
        event.preventDefault();
        back();
      }}
    >
      <div className={browse ? 'fury-move-list' : 'fury-move-page'}>
        <BookHeading
          back={back}
          browse={browse}
          browseAll={browseAll}
          at={at}
          earned={earned}
        />
        {browse ? (
          <Contents earned={earned} cover={cover} at={at} select={choose} />
        ) : (
          <>
            <Headline
              cover={cover}
              at={at}
              figure={figure}
              change={earned > 1 ? (by) => choose(at + by) : undefined}
            />
            <MoveTiming />
            <CountStrip
              figure={figure}
              round={trial.round}
              intro={BOOK_HINTS[figure.code]}
            />
            <div className="fury-move-tools">
              <MenuButton className="fury-watch" onClick={trial.demonstrate}>
                {trial.round.mode === 'watch' ? 'Stop' : 'Watch'}
              </MenuButton>
            </div>
            <div className="fury-move-invite">
              <p>
                <strong>Keeps your SPECIAL.</strong> Reuse after{' '}
                {Math.round(commandRestTicks(props.stop) * STEP)}s.
              </p>
              <MenuButton ref={play} onClick={practise}>
                Practice
              </MenuButton>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

/** The book and the ring keep one chosen routine, with no campaign progress to spend or bank. */
export function FuryMoves({
  host,
  rehearsalAt,
  stop,
  earned,
  art,
  audio,
  onBack,
  cover,
}: BookProps) {
  const [at, select] = useState(rehearsalAt ?? cover?.at ?? 0);
  const [practice, enter] = useState(rehearsalAt !== undefined);
  const pictures = useRef<PracticePictures | undefined>(undefined);
  useLayoutEffect(
    () => () => {
      pictures.current?.dispose();
      pictures.current = undefined;
    },
    [host],
  );
  const figure = at < earned ? FOOTWORK[at] : undefined;
  if (!figure) throw new Error('Move missing from the book');
  if (practice)
    return (
      <PracticeFloor
        earned={earned}
        host={host}
        audio={audio}
        art={art}
        pictures={art ? undefined : pictures}
        figure={figure}
        onBack={rehearsalAt === undefined ? () => enter(false) : onBack}
      />
    );
  return (
    <BookCard
      stop={stop}
      earned={earned}
      cover={cover}
      host={host}
      at={at}
      select={select}
      onBack={onBack}
      figure={figure}
      practise={() => enter(true)}
    />
  );
}
