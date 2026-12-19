import { MenuButton } from './paper/button';
import {
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { coatAt } from '../content/coats';
import { venueAt } from '../sim/content/venues';
import { actorDef } from '../sim/content/roster';
import type { FurySave } from '../save/save';
import type { FuryState } from '../sim/types/types';
import { coronersNote } from '../content/quips';
import { FuryNews } from './fury-feats';
import { FuryStats } from './fury-stats';
import { TitleGlyph } from './fury-title-art';
import './paper/coroner.css';
import './paper/results.css';

interface ResultsProps {
  stage: 'again' | 'report';
  state: FuryState;
  save: FurySave;
  fresh: boolean;
  daily: boolean;
  onAgain: () => void;
  onTitle: () => void;
}

/** What the pony is now. A different answer every death. */
const FATES = [
  'You are glue',
  'Dog food',
  'Pony tartare',
  'Lasagne',
  'Gelatine',
  'Gone to a farm upstate',
  'Violin strings',
  'A cautionary tale',
];

const LOSSES = ['doughnut', 'dizzy', 'cool'];

/** How the pony looks about it: a new record, or one of the ways of losing. */
function portrait(fresh: boolean, deaths: number, stop: number) {
  const coat = coatAt(stop);
  const curtain = coat === 'buttercup' ? '' : coat + '-';
  return (
    curtain + (fresh ? 'cup' : (LOSSES[deaths % LOSSES.length] ?? 'dizzy'))
  );
}

function Hoofprint() {
  return (
    <svg
      className="fury-hoofprint"
      viewBox="0 0 114 126"
      aria-hidden="true"
      fill="currentColor"
    >
      <g className="fury-spatter">
        <path d="M19 23Q-3 8 9 5Q16 5 19 23M87 20Q91 -1 97 6Q102 10 87 20M97 78Q117 74 113 85Q110 90 97 78M7 64Q-4 66 2 56Q7 52 7 64M30 101Q38 115 32 116Q27 115 30 101Z" />
        <circle cx="106" cy="31" r="4" />
        <circle cx="89" cy="107" r="3" />
        <circle cx="41" cy="122" r="3" />
      </g>
      <path
        fillRule="evenodd"
        d="M15 87C-1 39 18 11 54 10C90 8 112 49 94 89L79 96L77 109Q74 117 70 109L69 91L62 85Q98 34 55 33Q21 36 44 80L43 94L27 95L23 104L21 93L14 92ZM27 38L22 36L18 44L24 46ZM23 59H16L17 68H24ZM33 80L26 79L25 87H33ZM43 19L35 23L38 28L46 25ZM67 18L65 25L73 29L76 23ZM88 37L83 40L86 47L93 44ZM96 60H88L87 68H94ZM86 78L79 80L80 87L88 85Z"
      />
      <path
        fillRule="evenodd"
        d="M44 64C33 52 44 40 55 40C71 40 76 57 65 64V72H59V68H56V72H52V68H50V72H44ZM45 53Q42 62 52 59L53 56ZM58 56Q64 65 67 52Z"
      />
    </svg>
  );
}

function culprit({ killer }: FuryState) {
  return 'Killed by ' + (killer ? actorDef(killer).name : 'bad luck') + '.';
}

function Verdict({
  state,
  fresh,
  daily,
}: Pick<ResultsProps, 'state' | 'fresh' | 'daily'>) {
  const { tally, stop } = state;
  const where = venueAt(state.route, stop).title;
  const fate = FATES[(tally.deaths + stop) % FATES.length];
  return (
    <div className="fury-verdict">
      <div className="fury-victim">
        <img
          className="fury-portrait"
          src={
            '/arcade/curtain-' + portrait(fresh, tally.deaths, stop) + '.webp'
          }
          alt=""
          width={512}
          height={512}
        />
        <div>
          <p className="fury-where">
            {daily && 'Daily · '}Level {stop + 1} · {where}
          </p>
          <h2>{fresh ? 'New record!' : fate}</h2>
          <p>{culprit(state)}</p>
        </div>
      </div>
      <p className="fury-note">
        <b>Coroner’s note</b> {coronersNote(state)}
      </p>
    </div>
  );
}

function Findings({ state, save }: Pick<ResultsProps, 'state' | 'save'>) {
  const tally = state.tally;
  const accuracy = Math.round((100 * tally.perfects) / Math.max(1, tally.hits));
  return (
    <div className="fury-final">
      <p className="fury-score">
        <small>Score</small>
        {tally.score.toLocaleString('en-US')}
      </p>
      <FuryStats
        stats={[
          { label: 'Best', value: save.best },
          { label: 'Combo', value: tally.bestCombo },
          { label: 'Perfect', value: accuracy + '%' },
          { label: 'Style', value: '\u2605' + tally.style },
          { label: 'Deaths', value: tally.deaths },
        ]}
      />
      <FuryNews news={state.news} />
    </div>
  );
}

type Contact = 'pointer' | 'space' | null;

function guardKey(event: KeyboardEvent, down: RefObject<Contact>) {
  if (event.key !== ' ' && event.key !== 'Enter') return;
  if (event.type === 'keydown') {
    if (event.repeat) event.preventDefault();
    else if (event.key === ' ') down.current = 'space';
    return;
  }
  if (event.key !== ' ') return;
  if (down.current !== 'space') event.preventDefault();
  down.current = null;
}

/** Ignore a held Enter, a Space that started on the arena and old pointer releases.
 * Assistive technology can still send a click with no pointer sequence. */
function Retry({ state, onAgain }: Pick<ResultsProps, 'state' | 'onAgain'>) {
  const button = useRef<HTMLButtonElement>(null);
  const down = useRef<Contact>(null);
  const taken = useRef(false);
  useLayoutEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <MenuButton
      className="fury-button fury-play"
      ref={button}
      onPointerDown={(event) => {
        if (event.button === 0) down.current = 'pointer';
      }}
      onPointerCancel={() => {
        down.current = null;
      }}
      onKeyDown={(event) => guardKey(event, down)}
      onKeyUp={(event) => guardKey(event, down)}
      onClick={(event) => {
        if (taken.current || (event.detail > 0 && down.current !== 'pointer')) {
          event.preventDefault();
          return;
        }
        taken.current = true;
        onAgain();
      }}
    >
      <TitleGlyph name="play" />
      <span>
        Again<small>level {state.stop + 1}, perks and all</small>
      </span>
    </MenuButton>
  );
}

/** Keep the same retry button under the thumb as the coroner arrives. */
export function FuryResults({
  stage,
  state,
  save,
  fresh,
  daily,
  onAgain,
  onTitle,
}: ResultsProps) {
  const report = stage === 'report';
  return (
    <section
      className="fury-veil fury-results"
      data-stage={stage}
      aria-label={report ? 'Results' : 'Rematch'}
    >
      <div className="fury-autopsy" data-record={fresh}>
        {report ? (
          <section className="fury-findings" aria-label="Coroner’s report">
            <Hoofprint />
            <div className="fury-report">
              <Verdict state={state} fresh={fresh} daily={daily} />
              <Findings state={state} save={save} />
            </div>
          </section>
        ) : (
          <p className="fury-culprit">
            <TitleGlyph name="skull" />
            {culprit(state)}
          </p>
        )}
        <div className="fury-repeat">
          <Retry state={state} onAgain={onAgain} />
          {report ? (
            <MenuButton className="fury-button" onClick={onTitle}>
              Title
            </MenuButton>
          ) : (
            <span className="fury-stub">
              <small>Score</small>
              {state.tally.score.toLocaleString('en-US')}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
