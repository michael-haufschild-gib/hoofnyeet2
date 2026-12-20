import type { Run } from '../../../../../packages/host/src/index';
import { useGame } from '../../../../../packages/react/src/index';
import type { FuryTypes, FuryUi } from '../../game';
import { mouseLabel, type MouseBinding } from '../../save/keyboard';
import { powerAvailable } from '../../sim/types/footwork';
import { STEP } from '../../sim/tuning';
import { specialCost } from '../../sim/types/special';
import { spokenCap, useKeyLayout, useTouchLabels } from './context';

function mouseHint(value: MouseBinding) {
  if (value === 'wheel') return 'scroll up or down';
  return value === 1
    ? 'click the mouse wheel'
    : mouseLabel(value).toLowerCase();
}

function activeStop(ui: FuryUi) {
  return ui.state.stop;
}

const MASH = 'Mash HOOF and YEET as fast as possible!';

function yardDescription(ui: FuryUi) {
  const { yard, state } = ui;
  const round = state.demolition;
  if (!round || yard === null) return null;
  if (yard === 'ready' || yard === 'playing') return '';
  if (typeof yard === 'number') return yard;
  const result = yard === 'wrecked' ? 'You wrecked it!' : 'Time up!';
  return result + ' ' + (round.ticks * STEP).toFixed(3) + ' seconds.';
}

/** Keep the accessible control list in step with the physical pads during a tour. */
export function PadDescription({ run }: { run: Run<FuryTypes> | null }) {
  const keys = useKeyLayout(true);
  const touch = useTouchLabels();
  const stop = useGame(run, activeStop) ?? 0;
  const yard = useGame(run, yardDescription);
  if (yard !== null) {
    const instruction = yard === '' || typeof yard === 'number';
    return (
      <p id="fury-pads" className="fury-sr">
        {instruction && MASH}{' '}
        <span aria-live="polite" aria-atomic="true">
          {yard === 0 ? 'GO!' : yard}
        </span>
      </p>
    );
  }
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
      {keys.L.map(spokenCap).join(', ')} or {mouseHint(keys.mouse.L)}. Land{' '}
      {cost} kicks to charge Special. Tap Special or press{' '}
      {keys.S.map(spokenCap).join(', ')} or
      {mouseHint(keys.mouse.S)} to hit both sides. Yeet kicks right with{' '}
      {keys.R.map(spokenCap).join(', ')} or {mouseHint(keys.mouse.R)}. When AUTO
      fills, kick toward an enemy to fire.
      {power && (
        <>
          {' '}
          Tap Power or press {keys.P.map(spokenCap).join(', ')} or{' '}
          {mouseHint(keys.mouse.P)} to link moves. Power with Special keeps your
          charge.
        </>
      )}
    </p>
  );
}
