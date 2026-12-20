import { keyChange, mouseChange, type KeySlot } from '../../keyboard';
import {
  isMouseBinding,
  mouseLabel,
  readKeycap,
  type KeyLayout,
} from '../../save/keyboard';
import { MOVE_CALLS } from '../moves/rehearsal';

/** Until the player accepts a swap, the visible draft still owns both keys. */
export type KeyEdit = {
  readonly keys: KeyLayout;
  readonly message?: string;
} & (
  | { readonly mode: 'idle' }
  | { readonly mode: 'capture'; readonly slot: KeySlot }
  | {
      readonly mode: 'swap';
      readonly slot:
        | KeySlot
        | { readonly pad: KeySlot['pad']; readonly index: 'mouse' };
      readonly proposal: KeyLayout;
    }
);

type Stroke = Pick<
  KeyboardEvent,
  'code' | 'key' | 'repeat' | 'altKey' | 'ctrlKey' | 'metaKey' | 'isComposing'
>;

/** Leave native shortcuts and Escape to the browser. Tab abandons capture and moves on. */
export function captureKey(
  edit: Extract<KeyEdit, { mode: 'capture' }>,
  event: Stroke,
  power = true,
): KeyEdit | null {
  if (
    event.repeat ||
    event.isComposing ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.code === 'Escape'
  )
    return null;
  const { keys, slot } = edit;
  if (event.code === 'Tab') return { mode: 'idle', keys };
  const cap = readKeycap(event.code, event.key);
  if (!cap)
    return {
      ...edit,
      message: 'Use a letter, number, arrow, symbol or Space.',
    };
  const change = keyChange(keys, slot, cap);
  const action = MOVE_CALLS[slot.pad].name;
  if (!change.occupied)
    return {
      mode: 'idle',
      keys: change.keys,
      message: action + ' now uses ' + cap.label + '.',
    };
  const owner =
    !power && change.occupied.pad === 'P'
      ? 'reserved'
      : MOVE_CALLS[change.occupied.pad].name;
  const old = keys[slot.pad][slot.index]?.label;
  return {
    mode: 'swap',
    keys,
    slot,
    proposal: change.keys,
    message: `${cap.label} is ${owner}. Swap it with ${old} on ${action}?`,
  };
}

/** Mouse inputs trade places only after confirmation, including when POWER is locked. */
export function chooseMouse(
  keys: KeyLayout,
  pad: KeySlot['pad'],
  value: unknown,
  power: boolean,
): KeyEdit {
  if (!isMouseBinding(value)) return { mode: 'idle', keys };
  const change = mouseChange(keys, pad, value);
  const label = mouseLabel(value);
  const name = MOVE_CALLS[pad].name;
  if (!change.occupied)
    return {
      mode: 'idle',
      keys: change.keys,
      message: name + ' now uses ' + label + '.',
    };
  const owner =
    !power && change.occupied === 'P'
      ? 'reserved'
      : MOVE_CALLS[change.occupied].name;
  const old = mouseLabel(keys.mouse[pad]);
  return {
    mode: 'swap',
    slot: { pad, index: 'mouse' },
    proposal: change.keys,
    keys,
    message: `${label} is ${owner}. Swap it with ${old} on ${name}?`,
  };
}
