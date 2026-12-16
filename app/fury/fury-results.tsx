import { useEffect, useRef } from 'react';
import { coatAt } from '../../lib/fury/gear/coats';
import { realmAt, realmName } from '../../lib/fury/realms';
import { actorDef } from '../../lib/fury/roster';
import type { FurySave } from '../../lib/fury/save';
import type { FuryState } from '../../lib/fury/types';
import { coronersNote } from '../../lib/fury/view/quips';
import { FuryNews } from './fury-feats';
import { FuryStats } from './fury-stats';
import './fury-title.css';

interface ResultsProps {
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

/** The autopsy: how it ended, and one button to have another go at the level. */
export function FuryResults(props: ResultsProps) {
  const { state, save, fresh, daily, onAgain, onTitle } = props;
  const again = useRef<HTMLButtonElement | null>(null);
  useEffect(() => again.current?.focus(), []);
  const tally = state.tally;
  const accuracy = Math.round((100 * tally.perfects) / Math.max(1, tally.hits));
  const where = realmName(realmAt(state.route, state.stop).id);
  const level = state.stop + 1;
  const fate = FATES[(tally.deaths + state.stop) % FATES.length];
  const killer = state.killer ? actorDef(state.killer).name : 'bad luck';
  return (
    <section className="fury-veil fury-results" aria-label="Results">
      <img
        className="fury-portrait"
        src={
          '/arcade/curtain-' +
          portrait(fresh, tally.deaths, state.stop) +
          '.webp'
        }
        alt=""
        width={512}
        height={512}
      />
      <h2>{fresh ? 'New record!' : fate}</h2>
      <p className="fury-where">
        Level {level}: {where}
        {daily ? ' (daily)' : ''}
        <br />
        Killed by {killer}.
      </p>
      <p className="fury-tip">Coroner&apos;s note: {coronersNote(state)}</p>
      <FuryNews news={state.news} />
      <p className="fury-score">{tally.score.toLocaleString('en-US')}</p>
      <FuryStats
        stats={[
          { label: 'Best', value: save.best },
          { label: 'Combo', value: tally.bestCombo },
          { label: 'Perfect', value: accuracy + '%' },
          { label: 'Style', value: '\u2605' + tally.style },
          { label: 'Deaths', value: tally.deaths },
        ]}
      />
      <button
        type="button"
        className="fury-button fury-play"
        onClick={onAgain}
        ref={again}
      >
        Again
        <small>level {level}, perks and all</small>
      </button>
      <button type="button" className="fury-button" onClick={onTitle}>
        Title
      </button>
    </section>
  );
}
