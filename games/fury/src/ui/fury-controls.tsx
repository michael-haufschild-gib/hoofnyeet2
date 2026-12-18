import { useLayoutEffect, useRef } from 'react';
import type { DeviceClass } from '../../../../packages/core/src/index';
import { SPECIAL_COST } from '../sim/types/special';
import './fury-controls.css';

const MOVES = [
  {
    name: 'HOOF',
    action: 'Kick left',
    arrow: '←',
    key: 'A',
    mouse: 'Left click',
  },
  {
    name: 'SPECIAL',
    action: 'Both sides',
    arrow: '↑',
    key: 'W',
    mouse: 'Wheel click',
  },
  {
    name: 'YEET',
    action: 'Kick right',
    arrow: '→',
    key: 'S',
    mouse: 'Right click',
  },
];

function MoveLegend({ desktop }: { desktop: boolean }) {
  return (
    <ul className={desktop ? 'fury-bindings' : 'fury-bindings fury-thumbs'}>
      {MOVES.map(({ name, action, arrow, key, mouse }) => (
        <li key={name} data-move={name}>
          <h3>{name}</h3>
          <p>{action}</p>
          {desktop && (
            <>
              <div className="fury-keys">
                <kbd>{arrow}</kbd>
                <kbd>{key}</kbd>
                {name === 'YEET' && <kbd>D</kbd>}
              </div>
              <p className="fury-click">
                <i aria-hidden="true" />
                {mouse}
              </p>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

interface ControlsProps {
  device: DeviceClass;
  onBack: () => void;
  /** Only a new run waits here. Help from the title or pause menu goes straight back. */
  onPlay?: () => void;
  /** The endless level a new run would eventually replace. */
  replaces?: number;
}

/** Native modal focus and Escape keep the title or paused run underneath out of the way. */
export function FuryControls({
  device,
  onBack,
  onPlay,
  replaces,
}: ControlsProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  const desktop = device === 'desktop';
  return (
    <dialog
      className="fury-controls"
      aria-label="Controls"
      ref={dialog}
      onCancel={onBack}
    >
      <div className="fury-poster">
        <h2>
          <img src="/art/sprites/bone.webp" width={96} height={60} alt="" />
          Controls
          <img src="/art/sprites/bone.webp" width={96} height={60} alt="" />
        </h2>
        <p className="fury-method">
          {desktop
            ? 'Use arrow keys, A W S or mouse buttons.'
            : 'Tap a side. Hit SPECIAL when full.'}
        </p>
        <MoveLegend desktop={desktop} />
        <p className="fury-charge-tip">
          Land <b>{SPECIAL_COST} kicks</b>. Hit <b>SPECIAL</b>. Both sides eat
          shit.
        </p>
        {replaces !== undefined && (
          <p className="fury-replace">
            Your first clear or death replaces the level {replaces} save.
          </p>
        )}
        <button
          type="button"
          className="fury-button fury-play"
          onClick={onPlay ?? onBack}
          aria-keyshortcuts="Enter Space"
        >
          {onPlay ? 'Play' : 'Back'}
          {desktop && <small aria-hidden="true">Enter / Space</small>}
        </button>
        {onPlay && (
          <button
            type="button"
            className="fury-back"
            onClick={onBack}
            aria-label="Back"
            aria-keyshortcuts="Escape"
          >
            ×
          </button>
        )}
      </div>
    </dialog>
  );
}
