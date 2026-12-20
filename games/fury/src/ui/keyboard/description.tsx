import type { Run } from '../../../../../packages/host/src/index';
import { useGame } from '../../../../../packages/react/src/index';
import type { FuryTypes, FuryUi } from '../../game';
import { powerAvailable } from '../../sim/types/footwork';
import { specialCost } from '../../sim/types/special';
import { spokenCap, useKeyLayout, useTouchLabels } from './context';

function activeStop(ui: FuryUi) {
  return ui.state.stop;
}

/** Keep the accessible control list in step with the physical pads during a tour. */
export function PadDescription({ run }: { run: Run<FuryTypes> | null }) {
  const keys = useKeyLayout(true);
  const touch = useTouchLabels();
  const stop = useGame(run, activeStop) ?? 0;
  const power = powerAvailable(stop);
  const cost = specialCost(stop);
  if (touch)
    return (
      <p id="fury-pads" className="fury-sr">
        Tap HOOF to kick left or YEET to kick right. Land {cost} kicks to charge
        SPECIAL. Tap SPECIAL when gold to hit both sides. When AUTO fills, kick
        toward an enemy to fire.
        {power &&
          ' Tap POWER to link moves. POWER with SPECIAL keeps your charge.'}
      </p>
    );
  return (
    <p id="fury-pads" className="fury-sr">
      Tap either side to kick. Hoof kicks left with{' '}
      {keys.L.map(spokenCap).join(', ')} or left click. Land {cost} kicks to
      charge Special. Tap Special or press {keys.S.map(spokenCap).join(', ')} or
      click the mouse wheel to hit both sides. Yeet kicks right with{' '}
      {keys.R.map(spokenCap).join(', ')} or right click. When AUTO fills, kick
      toward an enemy to fire.
      {power && (
        <>
          {' '}
          Tap Power or press {keys.P.map(spokenCap).join(', ')} to link moves.
          Power with Special keeps your charge.
        </>
      )}
    </p>
  );
}
