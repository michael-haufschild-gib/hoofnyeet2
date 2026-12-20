import { keyChange, type KeySlot } from '../../keyboard';
import { readKeycap, type KeyLayout } from '../../save/keyboard';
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
      readonly slot: KeySlot;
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
