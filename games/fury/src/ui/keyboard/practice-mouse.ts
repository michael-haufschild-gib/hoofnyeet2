import {
  useLayoutEffect,
  useMemo,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { WheelStrokes } from '../../../../../packages/platform/src/index';
import { mouseActions } from '../../input';
import { KEY_ROWS } from '../../save/keyboard';
import type { useRehearsal } from '../moves/rehearse';
import { practiceMouse } from '../moves/rehearsal';
import { useKeyLayout } from './context';

type Trial = ReturnType<typeof useRehearsal>;

// The move strip also contains data-kick labels. Only an actual pad redirects a primary press.
function surface(target: EventTarget | null) {
  const button = target instanceof Element ? target.closest('button') : null;
  if (!button) return null;
  return KEY_ROWS.find((key) => key === button.dataset.kick);
}

function capture(event: PointerEvent<HTMLDialogElement>) {
  if (
    !event.isTrusted ||
    event.pointerType !== 'mouse' ||
    surface(event.target) !== null
  )
    return;
  event.currentTarget.setPointerCapture(event.pointerId);
}

function cancelMouse(trial: Trial, event: PointerEvent<HTMLDialogElement>) {
  if (event.pointerType !== 'mouse') return;
  for (let i = 0; i < 16; i++) trial.cancel('mouse' + i);
}

function listenWheel(
  node: HTMLDialogElement,
  trial: Trial,
  scroll: WheelStrokes,
  key: NonNullable<ReturnType<typeof practiceMouse>>,
) {
  const wheel = (event: WheelEvent) => {
    if (surface(event.target) === undefined) return;
    const stroke = scroll.read(event);
    if (stroke === 'pass') return;
    event.preventDefault();
    if (stroke === 'tail') return;
    trial.down('wheel', key, event.timeStamp);
    trial.up('wheel');
  };
  node.addEventListener('wheel', wheel, { passive: false });
  return () => node.removeEventListener('wheel', wheel);
}

/** Practice can borrow a paused fight's canvas. Its dialog owns the same mouse actions without binding the host. */
export function usePracticeMouse(
  dialog: RefObject<HTMLDialogElement | null>,
  trial: Trial,
  open: boolean,
) {
  const layout = useKeyLayout(true);
  const mouse = useMemo(() => mouseActions(layout), [layout]);
  const [scroll] = useState(() => new WheelStrokes());
  useLayoutEffect(() => {
    const node = dialog.current;
    const key = practiceMouse(null, 'wheel', mouse);
    if (!node || !key || !open) return;
    return listenWheel(node, trial, scroll, key);
  }, [dialog, mouse, open, scroll, trial]);

  function mapped(event: MouseEvent) {
    const pad = surface(event.target);
    if (pad === undefined) return null;
    const key = practiceMouse(pad, event.button, mouse);
    if (key) event.preventDefault();
    return key;
  }
  if (!open) return;
  return {
    onPointerDown: capture,
    onPointerCancel: (event: PointerEvent<HTMLDialogElement>) =>
      cancelMouse(trial, event),
    onMouseDown: (event: MouseEvent) => {
      const pad = mapped(event);
      if (pad)
        trial.down('mouse' + event.button, pad, event.nativeEvent.timeStamp);
    },
    onMouseUp: (event: MouseEvent) => {
      mapped(event);
      trial.up('mouse' + event.button);
    },
    onContextMenu: mapped,
    onAuxClick: mapped,
  };
}
