import type { Run } from '../../../../../packages/host/src/index';
import { useContext } from 'react';
import { useGame, useSignal } from '../../../../../packages/react/src/index';
import type { FuryTypes, FuryUi } from '../../game';
import { mouseLabel, type MouseBinding } from '../../save/keyboard';
import { powerAvailable } from '../../sim/types/footwork';
import { STEP } from '../../sim/tuning';
import { specialCost } from '../../sim/types/special';
import {
  KeyboardPage,
  spokenCap,
  useKeyLayout,
  useTouchLabels,
} from './context';

const CONTROLLER = {
  L: { cap: 'LB / L1', short: 'LB', position: 'Left shoulder' },
  P: { cap: 'LT / L2', short: 'LT', position: 'Left trigger' },
  S: { cap: 'A / ✕', short: 'A', position: 'Bottom face' },
  R: { cap: 'RB / R1', short: 'RB', position: 'Right shoulder' },
} as const;

/** The poster, score and arena follow the last device used, even on a touch screen. */
export function usePadLegend() {
  const page = useContext(KeyboardPage);
  return useSignal(page?.keyboard.pad ?? null) ? CONTROLLER : null;
}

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

function yardAnnouncement(yard: string | number, pad: boolean) {
  const instruction = yard === '' || typeof yard === 'number';
  return (
    <p id="fury-pads" className="fury-sr">
      {instruction && (pad ? 'Mash LB for HOOF and RB for YEET!' : MASH)}{' '}
      <span aria-live="polite" aria-atomic="true">
        {yard === 0 ? 'GO!' : yard}
      </span>
    </p>
  );
}

/** Keep the accessible control list in step with the physical pads during a tour. */
export function PadDescription({ run }: { run: Run<FuryTypes> | null }) {
  const keys = useKeyLayout(true);
  const touch = useTouchLabels();
  const pad = usePadLegend();
  const stop = useGame(run, activeStop) ?? 0;
  const yard = useGame(run, yardDescription);
  if (yard !== null) return yardAnnouncement(yard, !!pad);
  const power = powerAvailable(stop);
  const cost = specialCost(stop);
  if (pad)
    return (
      <p id="fury-pads" className="fury-sr">
        LB or L1 on the left shoulder kicks left with HOOF. RB or R1 on the
        right shoulder kicks right with YEET. Land {cost} kicks, then press A or
        Cross on the bottom face to fire SPECIAL when gold.
        {power &&
          ' LT or L2 on the left trigger links POWER moves. Pair POWER with SPECIAL to keep your charge.'}{' '}
        When AUTO fills, kick toward an enemy to fire. Start pauses. B or Circle
        goes back in menus.
      </p>
    );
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
      {keys.S.map(spokenCap).join(', ')} or {mouseHint(keys.mouse.S)} to hit
      both sides. Yeet kicks right with {keys.R.map(spokenCap).join(', ')} or{' '}
      {mouseHint(keys.mouse.R)}. When AUTO fills, kick toward an enemy to fire.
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
