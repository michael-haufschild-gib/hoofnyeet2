import { useLayoutEffect, useRef, useState } from 'react';
import type { Host } from '../../../../../packages/host/src/index';
import { PracticePictures } from '../../practice';
import type { FuryAudio } from '../../audio/audio';
import { FOOTWORK_BILL, FOOTWORK_FAMILIES } from '../../content/footwork';
import { FOOTWORK, CHORD_TICKS, type FootFigure } from '../../sim/footwork';
import { STEP } from '../../sim/tuning';
import { commandShow } from '../../sim/types/command';
import { COMMAND_REST_TICKS, FOOT_ENDS } from '../../sim/types/footwork';
import type { FuryKit } from '../../game';
import { MenuButton } from '../paper/button';
import { moveTargets, MOVE_CALLS, actionSymbol } from './rehearsal';
import { FACTORY_KEYS, KEY_ROWS } from '../../save/keyboard';
import { useKeyLayout } from '../keyboard/context';
import { CountStrip } from './pads';
import { PracticeTools, useRehearsal, type MoveLesson } from './rehearse';
import { PracticeFloor } from './studio';
import type { coverGuide } from './cover';
import { practiceStep, practiceTempo } from './rotation';
import './book.css';
import './practice.css';
import './studio.css';

interface GuideProps {
  cover?: ReturnType<typeof coverGuide>;
}

interface BookProps extends GuideProps {
  earned: number;
  rehearsalAt?: number;
  host: Host;
  audio: FuryAudio;
  art: FuryKit['art'] | null;
  beat: number;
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

function stageTempo({ slow, source }: MoveLesson) {
  if (slow) return 'Half speed for practice only.';
  if (source === 'Song') return 'Turn Song off for 160 BPM.';
  return source
    ? 'Tap Song for this fight’s beat.'
    : 'Take this beat into any fight.';
}

const PAD_CAPS = { L: 'LB', P: 'LT', S: 'A / ✕', R: 'RB' };

function Timing({ beat, source }: MoveLesson) {
  const layout = useKeyLayout();
  return (
    <div className="fury-move-timing">
      <p>
        <b>
          {source && source + ' · '}
          {Math.round(60 / beat)} BPM
        </b>{' '}
        · {Math.round(beat * 500)} ms/box.
      </p>
      <p>
        <b>–</b> Rest. Tap stacked {layout === FACTORY_KEYS ? 'arrows' : 'keys'}{' '}
        together within {Math.round(CHORD_TICKS * STEP * 1000)} ms.
      </p>
      <p className="fury-move-map">
        {KEY_ROWS.map((pad) => {
          const icon = actionSymbol(pad, layout);
          const label = layout[pad][0]?.label;
          return (
            <span key={pad}>
              {icon !== label ? icon + ' ' : ''}
              {MOVE_CALLS[pad].name}{' '}
              <kbd className="fury-key-only">{label}</kbd>
              <kbd className="fury-pad-only">{PAD_CAPS[pad]}</kbd>
            </span>
          );
        })}
      </p>
    </div>
  );
}

interface CardProps extends GuideProps {
  earned: number;
  host: Host;
  lesson: MoveLesson;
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
  const { host, cover, lesson, at, onBack, practise, select, earned } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const [browse, open] = useState(false);
  const trial = useRehearsal(host.platform, lesson, null);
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
              figure={lesson.figure}
              change={earned > 1 ? (by) => choose(at + by) : undefined}
            />
            <Timing {...lesson} />
            <CountStrip
              figure={lesson.figure}
              round={trial.round}
              intro={lesson.guide?.invite}
            />
            <PracticeTools trial={trial} />
            <div className="fury-move-invite">
              <p>
                <strong>{stageTempo(lesson)}</strong> No SPECIAL charge needed.
                Repeat after {Math.round(COMMAND_REST_TICKS * STEP)}s.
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

function useTempo(beat: number) {
  const [slow, setSlow] = useState(false);
  const [source, setSource] = useState<'Title' | 'Song'>('Title');
  return {
    ...practiceTempo(beat, source, slow),
    changeSpeed: () => setSlow(!slow),
    changeSource: () => setSource(source === 'Title' ? 'Song' : 'Title'),
  };
}

/** The book and the ring keep one chosen routine, with no campaign progress to spend or bank. */
export function FuryMoves({
  host,
  rehearsalAt,
  earned,
  art,
  audio,
  onBack,
  beat,
  cover,
}: BookProps) {
  const [at, select] = useState(rehearsalAt ?? cover?.at ?? 0);
  const [practice, enter] = useState(rehearsalAt !== undefined);
  const [pictures] = useState(() => (art ? undefined : new PracticePictures()));
  useLayoutEffect(() => pictures?.watch(host), [pictures, host]);
  const tempo = useTempo(beat);
  const figure = at < earned ? FOOTWORK[at] : undefined;
  if (!figure) throw new Error('Move missing from the book');
  const lesson = {
    figure,
    guide: practiceStep(figure, earned),
    ...tempo,
  };
  if (practice)
    return (
      <PracticeFloor
        earned={earned}
        host={host}
        audio={audio}
        art={art}
        pictures={pictures}
        select={(to = at) => select(to)}
        lesson={lesson}
        onBack={rehearsalAt === undefined ? () => enter(false) : onBack}
      />
    );
  return (
    <BookCard
      earned={earned}
      cover={cover}
      host={host}
      at={at}
      select={select}
      onBack={onBack}
      lesson={lesson}
      practise={() => enter(true)}
    />
  );
}
