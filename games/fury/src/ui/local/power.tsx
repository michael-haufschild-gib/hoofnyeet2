import { useSignal } from '../../../../../packages/react/src/index';
import { powerFor } from '../../local/power';
import { TitleGlyph } from '../fury-title-art';
import { MenuButton } from '../paper/button';

/** Enabling once gives up the whole run's right to bank, including subsequent retries. */
export function PowerToggle({ kit }: { kit: object }) {
  const power = powerFor(kit);
  const mode = useSignal(power?.mode ?? null);
  if (!power) return null;
  return (
    <MenuButton
      id="__furyPowerToggle"
      className="fury-button"
      aria-pressed={mode === 'on'}
      onClick={() => power.toggle()}
    >
      <span>
        Debug mode · {mode === 'on' ? 'On' : 'Off'}
        <br />
        <small>
          {mode === 'off'
            ? 'Enable random POWER'
            : mode === 'spent'
              ? 'Normal POWER'
              : 'Random POWER'}{' '}
          · No saves until title
        </small>
      </span>
    </MenuButton>
  );
}

/** Keep the pause symbol and its 44px hit area. The tab stays out of the score and both lanes. */
export function PowerBadge({ kit }: { kit: object }) {
  const mode = useSignal(powerFor(kit)?.mode ?? null);
  if (!mode || mode === 'off') return <TitleGlyph name="pause" />;
  return (
    <svg
      id="__furyPowerBadge"
      width="36"
      height="36"
      overflow="visible"
      viewBox="0 0 36 36"
      pointerEvents="none"
    >
      <path fill="currentColor" d="M9 4H16V21H9ZM20 4H27V21H20Z" />
      <rect x="-9" y="22" width="54" height="16" rx="5" fill="var(--ink)" />
      <text
        x="18"
        y="33.5"
        textAnchor="middle"
        fill="#ffe14b"
        fontSize="10"
        fontWeight="900"
      >
        {mode === 'on' ? 'DEBUG' : 'UNSAVED'}
      </text>
    </svg>
  );
}
