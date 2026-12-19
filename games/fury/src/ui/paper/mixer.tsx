import { useRef, type KeyboardEvent, type RefObject } from 'react';
import type { FuryMixerState } from '../../audio/menu';
import { TitleGlyph } from '../fury-title-art';
import { MenuButton } from './button';

type Channel = 'music' | 'effects';
type Toggle = (part: Channel, unlock: boolean) => void;

const CHANNELS = {
  music: { name: 'Music', icon: 'music' },
  effects: { name: 'Sound', icon: 'sound' },
} as const;

const STAMP = {
  on: 'On',
  off: 'Off',
  tap: 'Tap',
  loading: 'Wait',
  unavailable: 'N/A',
};

function pressed(state: FuryMixerState) {
  if (state === 'on') return true;
  if (state === 'off') return false;
  return undefined;
}

type Activation = 'key' | 'pointer' | null;

function rememberKey(
  event: KeyboardEvent,
  unlock: RefObject<Activation>,
  waiting: boolean,
) {
  if (event.key !== ' ' && event.key !== 'Enter') return;
  unlock.current = waiting ? 'key' : null;
}

function MixerButton({
  part,
  state,
  onToggle,
}: {
  part: Channel;
  state: FuryMixerState;
  onToggle: Toggle;
}) {
  const { name, icon } = CHANNELS[part];
  const waiting = state === 'tap';
  const label = waiting ? 'tap to enable' : state;
  // The device can start running between pointerdown and click.
  const unlock = useRef<Activation>(null);
  const clear = () => {
    unlock.current = null;
  };
  return (
    <MenuButton
      className="fury-mixer"
      data-state={state}
      aria-label={name + ' ' + label}
      aria-pressed={pressed(state)}
      title={waiting ? 'Tap here or start a run to allow playback.' : undefined}
      onPointerDown={(event) => {
        unlock.current = event.button === 0 && waiting ? 'pointer' : null;
      }}
      onPointerCancel={clear}
      onBlur={clear}
      onKeyDown={(event) => rememberKey(event, unlock, waiting)}
      onClick={(event) => {
        const source = event.detail > 0 ? 'pointer' : 'key';
        // A controller can change the saved mix while the browser still requires a tap.
        const controller =
          !event.isTrusted &&
          event.currentTarget.closest('[data-kiln-pad]') !== null;
        const enable = !controller && (waiting || unlock.current === source);
        clear();
        onToggle(part, enable);
      }}
    >
      <span className="fury-dial">
        <TitleGlyph name={icon} />
      </span>
      <span>{name}</span>
      <b>{STAMP[state]}</b>
    </MenuButton>
  );
}

/** Keep both channels in the footer's focus and layout order. */
export function MixerButtons({
  music,
  effects,
  onToggle,
}: {
  music: FuryMixerState;
  effects: FuryMixerState;
  onToggle: Toggle;
}) {
  return (
    <>
      <MixerButton part="music" state={music} onToggle={onToggle} />
      <MixerButton part="effects" state={effects} onToggle={onToggle} />
    </>
  );
}
