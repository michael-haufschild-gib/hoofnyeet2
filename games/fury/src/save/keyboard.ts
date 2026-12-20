import type { SaveSchema } from '../../../../packages/core/src/index';
import type { FootPad } from '../sim/types/footwork';

/** Physical position for play, local keycap for the player who bound it. */
export interface BoundKey {
  readonly code: string;
  readonly label: string;
}

/** Left to right on the playfield. The first key is the one shown in compact hints. */
export const KEY_ROWS = ['L', 'P', 'S', 'R'] as const;

/** Vertical wheel movement is a different input from clicking the wheel. */
export type MouseBinding = number | 'wheel';

/** Two keyboard slots and an independent mouse binding for each action. */
export type KeyLayout = Readonly<
  Record<FootPad, readonly BoundKey[]> & {
    mouse: Readonly<Record<FootPad, MouseBinding>>;
  }
>;

/** Both arrows and the WASD diamond read left to right across the four pads. */
export const FACTORY_KEYS: KeyLayout = {
  L: [
    { code: 'KeyA', label: 'A' },
    { code: 'ArrowLeft', label: '←' },
  ],
  P: [
    { code: 'KeyS', label: 'S' },
    { code: 'ArrowDown', label: '↓' },
  ],
  S: [
    { code: 'KeyW', label: 'W' },
    { code: 'ArrowUp', label: '↑' },
  ],
  R: [
    { code: 'KeyD', label: 'D' },
    { code: 'ArrowRight', label: '→' },
  ],
  mouse: { L: 0, P: 'wheel', S: 1, R: 2 },
};

/** The five standard buttons plus the wheel. Other buttons can report their own number. */
export const MOUSE_MENU = [0, 1, 2, 'wheel', 3, 4] as const;

/** Use the same button numbers as the device. Browser button zero is the first button. */
export function mouseLabel(button: MouseBinding) {
  if (button === 'wheel') return 'Scroll ↕';
  return (
    ['Left click', 'Middle click', 'Right click'][button] ??
    'Mouse ' + (button + 1)
  );
}

/** MouseEvent.buttons has one bit per button. */
export function isMouseBinding(raw: unknown): raw is MouseBinding {
  return (
    raw === 'wheel' ||
    (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < 16)
  );
}

const FIXED: Readonly<Record<string, string>> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Space: 'Space',
  NumpadAdd: 'N+',
  NumpadSubtract: 'N−',
  NumpadMultiply: 'N×',
  NumpadDivide: 'N÷',
  NumpadDecimal: 'N.',
};
const PRINTING =
  /^(Key[A-Z]|Digit[0-9]|Intl(Backslash|Ro|Yen)|Backquote|Backslash|Bracket(Left|Right)|Comma|Equal|Minus|Period|Quote|Semicolon|Slash)$/u;

/** Keep navigation, browser shortcuts, dead keys and composition out of the fight. */
export function readKeycap(code: string, key: string): BoundKey | null {
  if (Object.hasOwn(FIXED, code)) return { code, label: FIXED[code] ?? code };
  if (/^Numpad[0-9]$/u.test(code)) return { code, label: 'N' + code.slice(-1) };
  if (!PRINTING.test(code) || !/^[^\p{C}\p{M}\p{Z}]$/u.test(key)) return null;
  const upper = key.toUpperCase();
  return { code, label: upper.length === key.length ? upper : key };
}

function validRow(raw: unknown, length: number, claimed: Set<string>) {
  if (!Array.isArray(raw) || raw.length !== length) return null;
  const row: BoundKey[] = [];
  for (const item of raw) {
    if (
      !item ||
      typeof item.code !== 'string' ||
      typeof item.label !== 'string'
    )
      return null;
    const key = readKeycap(item.code, item.label);
    if (!key || claimed.has(key.code)) return null;
    claimed.add(key.code);
    row.push(key);
  }
  return row;
}

/** A player may swap back, restore, or reload the factory rows. All three should look identical. */
export function sameKeyboard(a: KeyLayout, b: KeyLayout) {
  return KEY_ROWS.every(
    (pad) =>
      a.mouse[pad] === b.mouse[pad] &&
      a[pad].length === b[pad].length &&
      a[pad].every((key, index) => {
        const other = b[pad][index];
        return other?.code === key.code && other.label === key.label;
      }),
  );
}

function parse(raw: unknown) {
  if (!raw || typeof raw !== 'object') return FACTORY_KEYS;
  const mouse = Reflect.get(raw, 'mouse');
  if (!mouse || typeof mouse !== 'object') return FACTORY_KEYS;
  const keys = { ...FACTORY_KEYS, mouse: { ...FACTORY_KEYS.mouse } };
  const claimed = new Set<string>();
  const buttons = new Set<MouseBinding>();
  for (const pad of KEY_ROWS) {
    const row = validRow(Reflect.get(raw, pad), 2, claimed);
    const button = Reflect.get(mouse, pad);
    if (!row || !isMouseBinding(button) || buttons.has(button))
      return FACTORY_KEYS;
    buttons.add(button);
    keys[pad] = row;
    keys.mouse[pad] = button;
  }
  return sameKeyboard(keys, FACTORY_KEYS) ? FACTORY_KEYS : keys;
}

const ORIGINAL = {
  L: ['KeyA', 'KeyF', 'ArrowLeft'],
  P: ['KeyE', 'ArrowDown'],
  S: ['KeyW', 'ArrowUp'],
  R: ['KeyS', 'KeyD', 'KeyJ', 'ArrowRight'],
};

// Explicit rebindings take precedence over every default, including keys
// swapped across actions. Prefer the old primary when three slots changed.
function playerChoices(row: BoundKey[], pad: FootPad) {
  return row
    .filter(
      (key, i) =>
        key.code !== ORIGINAL[pad][i] ||
        (key.code.startsWith('Key') && key.label !== key.code.slice(-1)),
    )
    .slice(0, 2);
}

function editedLetter(pad: FootPad, old: KeyLayout, row: readonly BoundKey[]) {
  return (
    row.length === 1 &&
    (row[0] === old[pad][0] || (pad === 'R' && row[0] === old[pad][1]))
  );
}

function restoreRow(
  pad: FootPad,
  old: KeyLayout,
  edits: KeyLayout,
  occupied: Set<string>,
) {
  const row = [...edits[pad]];
  const primary = editedLetter(pad, old, row);
  const defaults = [...FACTORY_KEYS[pad]];
  // A player who replaced the letter expects to keep the arrow and vice versa.
  if (primary) defaults.reverse();
  for (const candidate of [...defaults, ...old[pad]]) {
    if (row.length === 2) break;
    if (occupied.has(candidate.code)) continue;
    if (candidate === FACTORY_KEYS[pad][0] && !primary) row.unshift(candidate);
    else row.push(candidate);
    occupied.add(candidate.code);
  }
  return row;
}

function migrateKeys(raw: unknown) {
  if (!raw || typeof raw !== 'object') return FACTORY_KEYS;
  const claimed = new Set<string>();
  const old = { ...FACTORY_KEYS };
  const keys = { ...FACTORY_KEYS };
  const occupied = new Set<string>();
  for (const pad of KEY_ROWS) {
    const row = validRow(Reflect.get(raw, pad), ORIGINAL[pad].length, claimed);
    if (!row) return FACTORY_KEYS;
    old[pad] = row;
    keys[pad] = playerChoices(row, pad);
    for (const key of keys[pad]) occupied.add(key.code);
  }
  for (const pad of KEY_ROWS) keys[pad] = restoreRow(pad, old, keys, occupied);
  return keys;
}

/** Device controls live apart from progress, so a run, replay or save migration cannot roll them back. */
export const KEYBOARD_SAVE: SaveSchema<KeyLayout> = {
  key: 'hoof-and-yeet:fury:keyboard',
  version: 2,
  fresh: () => FACTORY_KEYS,
  parse,
  migrate: { 1: migrateKeys },
};
