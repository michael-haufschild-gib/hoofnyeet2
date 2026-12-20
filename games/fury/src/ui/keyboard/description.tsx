import type { Run } from '../../../../../packages/host/src/index';
import { useGame } from '../../../../../packages/react/src/index';
import type { FuryTypes, FuryUi } from '../../game';
import { powerAvailable } from '../../sim/types/footwork';
import { SPECIAL_COST } from '../../sim/types/special';
import { spokenCap, useKeyLayout } from './context';

function hasPower(ui: FuryUi) {
  return powerAvailable(ui.state.stop);
}

/** Keep the accessible control list in step with the physical pads during a tour. */
export function PadDescription({ run }: { run: Run<FuryTypes> | null }) {
  const keys = useKeyLayout(true);
  const power = useGame(run, hasPower);
  return (
    <p id="fury-pads" className="fury-sr">
      Tap either side to kick. Hoof kicks left with{' '}
      {keys.L.map(spokenCap).join(', ')} or left click. Land {SPECIAL_COST}{' '}
      kicks to charge Special. Tap Special or press{' '}
      {keys.S.map(spokenCap).join(', ')} or click the mouse wheel to hit both
      sides. Yeet kicks right with {keys.R.map(spokenCap).join(', ')} or right
      click. When AUTO fills, kick toward an enemy to fire.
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
