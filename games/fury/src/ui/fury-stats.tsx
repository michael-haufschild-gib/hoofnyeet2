import type { ReactNode } from 'react';
import { TitleGlyph } from './fury-title-art';
import { furyClock } from '../sim/clock';
import type { FuryState } from '../sim/types/types';
import type { FuryClock } from '../sim/types/career';
import { STEP } from '../sim/tuning';

/** One labelled figure on a record sheet. */
export interface FuryStat {
  label: string;
  value: string | number;
}

function shown(value: string | number) {
  return typeof value === 'number' ? value.toLocaleString('en-US') : value;
}

/** A row of labelled figures, used by the title and the results card. */
export function FuryStats({ stats }: { stats: FuryStat[] }) {
  return (
    <dl className="fury-records">
      {stats.map((stat) => (
        <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd>{shown(stat.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

const tickRate = Math.round(1 / STEP);

function pair(n: number) {
  return String(n).padStart(2, '0');
}

/** Keep every simulation tick distinct, even on runs past midnight. */
export function finishTime(ticks: number) {
  const whole = Math.floor(ticks / tickRate);
  const ms = Math.round(((ticks % tickRate) * 1000) / tickRate);
  const fraction = String(ms).padStart(3, '0');
  const minutes = Math.floor(whole / 60);
  const hours = Math.floor(minutes / 60);
  const lead = hours ? hours + ':' + pair(minutes % 60) : String(minutes);
  return lead + ':' + pair(whole % 60) + '.' + fraction;
}

/** The same two readings travel with the judges after the perk shop sells out. */
export function FurySplits({ clock }: { clock: FuryClock }) {
  return (
    <dl className="fury-splits" aria-label="Finish times">
      <div>
        <dt>Level</dt>
        <dd>{finishTime(clock.levelTicks)}</dd>
      </div>
      <div>
        <dt>{clock.partial ? 'Run since update' : 'Run'}</dt>
        <dd>{finishTime(clock.runTicks)}</dd>
      </div>
    </dl>
  );
}

/** When the keys retire, tuck the time and the earned lesson under the fight. */
export function FuryFinishBoard({
  state,
  ticket,
}: {
  state: FuryState;
  ticket: ReactNode;
}) {
  const kills = state.tally.kills - state.checkpoint.tally.kills;
  return (
    <div className="fury-finish-board">
      {!ticket && (
        <div className="fury-body-count">
          <strong>
            <TitleGlyph name="skull" />
            {kills} {kills === 1 ? 'body bag' : 'body bags'}
          </strong>
        </div>
      )}
      <FurySplits clock={furyClock(state)} />
      {ticket}
    </div>
  );
}
