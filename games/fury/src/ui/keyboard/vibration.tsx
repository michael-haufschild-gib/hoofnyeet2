import type { FuryAudio } from '../../audio/audio';
import { useSignal } from '../../../../../packages/react/src/index';
import { MenuButton } from '../paper/button';

/** Keep the label fixed when a reader announces the new checked state. */
export function VibrationButton({
  device,
}: {
  device: NonNullable<FuryAudio['vibration']>;
}) {
  const on = useSignal(device.enabled);
  const temporary = useSignal(device.temporary);
  return (
    <div className="fury-rumble">
      <MenuButton
        role="switch"
        aria-label="Vibration"
        aria-checked={on === true}
        onClick={device.toggle}
      >
        <span>Vibration</span>
        <b aria-hidden="true">{on ? 'On' : 'Off'}</b>
      </MenuButton>
      {temporary && <output>This session only</output>}
    </div>
  );
}
