import type { Run } from '../../../../../packages/host/src/index';
import { useContext } from 'react';
import { useGame, useSignal } from '../../../../../packages/react/src/index';
import type { FuryTypes, FuryUi } from '../../game';
import { PAD_GUIDES } from '../../keyboard';
import {
  FACTORY_KEYS,
  mouseLabel,
  type MouseBinding,
} from '../../save/keyboard';
import { powerAvailable } from '../../sim/types/footwork';
import { STEP } from '../../sim/tuning';
import { specialCost } from '../../sim/types/special';
import {
  KeyboardPage,
  spokenCap,
  useKeyLayout,
  useTouchLabels,
} from './context';

/** The poster, score and arena follow the last device used, even on a touch screen. */
export function usePadLegend() {
  const page = useContext(KeyboardPage);
  const legend = useSignal(page?.keyboard.pad ?? null);
  return legend ? PAD_GUIDES[legend] : null;
}

/** Pair each printed symbol with the name a player hears. */
export function padGlyph(cap: string, spoken: string, className?: string) {
  if (cap === spoken) return <span className={className}>{cap}</span>;
  return (
    <>
      <span className="fury-sr">{spoken}</span>
      <span className={className} aria-hidden="true">
        {cap}
      </span>
    </>
  );
}

function menuGuide(select: string, back: string, pause: string) {
  return `D-pad menus · ${select} Select · ${back} Back · ${pause} Pause`;
}

/** Name the active layout and the bindings available at this stop. */
export function useControlsMethod(desktop: boolean, power: boolean) {
  const layout = useKeyLayout();
  const pad = usePadLegend();
  if (pad)
    return padGlyph(
      menuGuide(pad.S.short, pad.back, pad.pause),
      menuGuide(pad.S.spoken, pad.backName, pad.pause),
    );
  if (!desktop) return 'Tap either side. Or both, you animal.';
  if (layout !== FACTORY_KEYS) return 'Use any key shown or the mouse.';
  return power
    ? 'Arrow keys, W A S D or mouse.'
    : 'Arrow keys, A W D or mouse buttons.';
}

/** Preserve the button’s accessible name while showing the desktop shortcut. */
export function DesktopHint() {
  const pad = usePadLegend();
  return (
    <small aria-hidden="true">
      <span className="fury-key-only">Enter / Space</span>
      <span className="fury-pad-only">
        {pad && pad.S.cap === pad.S.short ? pad.S.cap : 'Bottom face button'}
      </span>
    </small>
  );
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

function yardAnnouncement(
  yard: string | number,
  pad: ReturnType<typeof usePadLegend>,
) {
  const instruction = yard === '' || typeof yard === 'number';
  const prompt = pad
    ? 'Mash ' + pad.L.short + ' for HOOF and ' + pad.R.short + ' for YEET!'
    : MASH;
  return (
    <p id="fury-pads" className="fury-sr">
      {instruction && prompt}{' '}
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
  if (yard !== null) return yardAnnouncement(yard, pad);
  const power = powerAvailable(stop);
  const cost = specialCost(stop);
  if (pad)
    return (
      <p id="fury-pads" className="fury-sr">
        {pad.L.spoken} on the left shoulder kicks left with HOOF. {pad.R.spoken}{' '}
        on the right shoulder kicks right with YEET. Land {cost} kicks, then
        press {pad.S.spoken} on the bottom face to fire SPECIAL when gold.
        {power && (
          <>
            {' '}
            {pad.P.spoken} on the left trigger links POWER moves. Pair POWER
            with SPECIAL to keep your charge.
          </>
        )}{' '}
        When AUTO fills, kick toward an enemy to fire. {pad.pause} pauses.{' '}
        {pad.backName} goes back in menus.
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
