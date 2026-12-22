import { CLIMATE, climateRole } from '../content/climate';
import { MenuButton } from './paper/button';
import {
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { OpenCasket } from './cameos/casket';
import { venueAt } from '../sim/content/venues';
import { actorDef, type ActorId, type Gait } from '../sim/content/roster';
import type { FurySave } from '../save/save';
import type { FuryState } from '../sim/types/types';
import { freshRetryTip } from './moves/cover';
import { coronersNote } from '../content/quips';
import { FuryNews } from './fury-feats';
import { furyClock } from '../sim/clock';
import { FurySplits, FuryStats } from './fury-stats';
import { TitleGlyph } from './fury-title-art';

interface ResultsProps {
  stage: 'again' | 'report';
  state: FuryState;
  save: FurySave;
  fresh: boolean;
  free: boolean;
  onAgain: () => void;
  onTitle: () => void;
}

const EPITAPHS: Partial<Record<ActorId, string>> = {
  sheep: 'Counted one. Slept forever.',
  panicWool: 'Shear bloody murder.',
  goose: 'Black tie funeral.',
  fireGoose: 'Pre-cremated.',
  foreMan: 'The arse lives on.',
  hindMan: 'Rear-ended.',
  costume: 'Two men. One alibi.',
  flexPig: 'Pork slam.',
  palePig: 'He needed the blood.',
  wiener: 'Death by hot dog.',
  fireWagon: 'Sirens at the wake.',
  buck: 'Buried with the nuts.',
  groom: 'Till death. That was quick.',
  rooster: 'Serves four.',
  eggatha: 'Free-range murder.',
  porkchop: 'Buried under bacon.',
  panicEgg: 'Sunny side down.',
  aceEgg: 'Pilot over easy.',
  baler: 'Now sold by the bale.',
  donut: 'Rest in grease.',
  jaws: 'Open casket. No jaw.',
  piano: 'Buried in A flat.',
  grand: 'Buried in A flat.',
  cabinet: 'Filed under glue.',
  stamp: 'Death approved.',
  officeGoose: 'Position now vacant.',
  moderator: 'Permanently banned.',
  podfather: 'Three hours left.',
  skeleton: 'Spare parts.',
  ghost: 'You haunt it now.',
  rescue: 'Dead on arrival.',
  ufo: 'Beamed straight up.',
  mothership: 'Abducted. Kept the legs.',
  lobster: 'Buried at bidet.',
  boar: 'Extinct. Again.',
  diva: 'A hearse in B flat.',
  appendix: 'Organ donor.',
  grinder: 'Now sold by weight.',
  tnt: 'Several small funerals.',
  casket: 'Free delivery.',
  reaper: 'No running by the pool.',
  turkey: 'You’re the stuffing.',
  cuckoo: 'Time of death? Yes.',
  sun: 'SPF zero.',
  blueSun: 'SPF zero.',
};

const LAST_STEPS: Record<Gait, string> = {
  walk: 'Trampled at a stroll.',
  drive: 'Roadkill. Still warm.',
  roll: 'Flat rate burial.',
  fly: 'Death by air mail.',
  hop: 'Bounced to bits.',
  float: 'You float too, now.',
};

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

function deathNotice({ killer, route, stop }: FuryState) {
  if (!killer) return { by: 'bad luck', line: 'Back in a bit.' };
  if (climateRole(venueAt(route, stop).level, killer))
    return { by: CLIMATE.name, line: 'Carbon hoofprint.' };
  const actor = actorDef(killer);
  return { by: actor.name, line: EPITAPHS[killer] ?? LAST_STEPS[actor.gait] };
}

function Verdict({ state, free }: Pick<ResultsProps, 'state' | 'free'>) {
  const { tally, stop } = state;
  const where = venueAt(state.route, stop).title;
  const { by, line } = deathNotice(state);
  return (
    <div className="fury-verdict">
      <p className="fury-where">
        {free && 'Free Play · '}Level {stop + 1} · {where}
      </p>
      <h2 id="fury-decision">YOU DIED</h2>
      <OpenCasket stop={stop} deaths={tally.deaths} />
      <div className="fury-obituary">
        <p id="fury-cause">Killed by {by}.</p>
        <p>{line}</p>
      </div>
      <p className="fury-note">
        <b>Coroner’s note</b> {freshRetryTip(state) ?? coronersNote(state)}
      </p>
      <FurySplits clock={furyClock(state)} />
    </div>
  );
}

function Findings({
  state,
  save,
  fresh,
  free,
}: Pick<ResultsProps, 'state' | 'save' | 'fresh' | 'free'>) {
  const tally = state.tally;
  const accuracy = Math.round((100 * tally.perfects) / Math.max(1, tally.hits));
  return (
    <div className="fury-final">
      <Hoofprint />
      <p className="fury-score">
        <small>Score{fresh && ' · New record!'}</small>
        {tally.score.toLocaleString('en-US')}
      </p>
      <FuryStats
        stats={[
          free || fresh || save.best === 0
            ? { label: 'Kills', value: tally.kills }
            : { label: 'Best', value: save.best },
          { label: 'Combo', value: tally.bestCombo },
          { label: 'Perfect', value: accuracy + '%' },
          { label: 'Retry score', value: state.checkpoint.tally.score },
          { label: 'Style', value: '\u2605' + tally.style },
          { label: 'Deaths', value: tally.deaths },
        ]}
      />
      {!free && <FuryNews news={state.news} />}
    </div>
  );
}

type Contact = 'pointer' | 'space' | null;

function guardKey(event: KeyboardEvent, down: RefObject<Contact>) {
  if (event.key !== ' ') return;
  if (event.type === 'keydown') {
    down.current = 'space';
    return;
  }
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
      aria-describedby="fury-decision fury-cause"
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
        Again
        <small>
          Level {state.stop + 1} ·{' '}
          {state.checkpoint.perks.length ? 'perks kept' : 'full health'}
        </small>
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
  free,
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
            <div className="fury-report">
              <Verdict state={state} free={free} />
              <Findings state={state} save={save} fresh={fresh} free={free} />
            </div>
          </section>
        ) : (
          <p className="fury-culprit" id="fury-cause">
            <TitleGlyph name="skull" />
            Killed by {deathNotice(state).by}.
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
              <small id="fury-decision">YOU DIED</small>
              <span className="fury-sr">Score</span>
              {state.tally.score.toLocaleString('en-US')}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
