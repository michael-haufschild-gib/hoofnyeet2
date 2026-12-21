import { useMemo } from 'react';
import type { FurySave } from '../../save/save';
import { specialCost } from '../../sim/types/special';
import { venueAt } from '../../sim/content/venues';
import { blankFury } from '../../sim/fresh';
import { SUPERS } from '../../sim/types/auto';
import { specialCharge } from '../../sim/combat/charge';

/** Both numbers follow the same checkpoint rules as Keep kicking, including Head Start. */
export function ReturningBill({ run }: { run: NonNullable<FurySave['run']> }) {
  const s = useMemo(() => blankFury({ seed: run.seed, resume: run }), [run]);
  const venue = venueAt(s.route, s.stop);
  const count = s.tally.kills;
  const charge = specialCharge(s);
  const cost = specialCost(s.stop);
  const { armed, weapon, meter } = s.meter;
  const auto = armed
    ? SUPERS.find((item) => item.id === weapon)?.name
    : Math.floor(meter * 100) + '%';
  return (
    <p className="fury-pitch">
      <span className="fury-next-stop">
        Next stop <b>{venue.title}</b>
      </span>
      <span className="fury-indictment">
        {count ? (
          <>
            {count.toLocaleString('en-US')} {count === 1 ? 'count' : 'counts'}{' '}
            of hoofslaughter
          </>
        ) : (
          'No witnesses. Yet.'
        )}
      </span>
      <br />
      <b>SPECIAL</b> {charge === cost ? 'full' : charge + '/' + cost}
      {' · '}
      <b>AUTO</b> {auto}
    </p>
  );
}
