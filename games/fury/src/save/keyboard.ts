import type { SaveSchema } from '../../../../packages/core/src/index';
import type { FootPad } from '../sim/types/footwork';

/** Physical position for play, local keycap for the player who bound it. */
export interface BoundKey {
  readonly code: string;
  readonly label: string;
}

/** Left to right on the playfield. The first key is the one shown in compact hints. */
export const KEY_ROWS = ['L', 'P', 'S', 'R'] as const;

/** A primary and the alternatives for each action. */
export type KeyLayout = Readonly<Record<FootPad, readonly BoundKey[]>>;

/** Old saves and a restored keyboard keep all the original aliases. */
export const FACTORY_KEYS: KeyLayout = {
  L: [
    { code: 'KeyA', label: 'A' },
    { code: 'KeyF', label: 'F' },
    { code: 'ArrowLeft', label: '←' },
  ],
  P: [
    { code: 'KeyE', label: 'E' },
    { code: 'ArrowDown', label: '↓' },
  ],
  S: [
    { code: 'KeyW', label: 'W' },
    { code: 'ArrowUp', label: '↑' },
  ],
  R: [
    { code: 'KeyS', label: 'S' },
    { code: 'KeyD', label: 'D' },
    { code: 'KeyJ', label: 'J' },
    { code: 'ArrowRight', label: '→' },
  ],
};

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

function validRow(raw: unknown, pad: FootPad, claimed: Set<string>) {
  if (!Array.isArray(raw) || raw.length !== FACTORY_KEYS[pad].length)
    return null;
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
      a[pad].length === b[pad].length &&
      a[pad].every((key, index) => {
        const other = b[pad][index];
        return other?.code === key.code && other.label === key.label;
      }),
  );
}

function parse(raw: unknown) {
  if (!raw || typeof raw !== 'object') return FACTORY_KEYS;
  const keys = { ...FACTORY_KEYS };
  const claimed = new Set<string>();
  for (const pad of KEY_ROWS) {
    const row = validRow(Reflect.get(raw, pad), pad, claimed);
    if (!row) return FACTORY_KEYS;
    keys[pad] = row;
  }
  return sameKeyboard(keys, FACTORY_KEYS) ? FACTORY_KEYS : keys;
}

/** Device controls live apart from progress, so a run, replay or save migration cannot roll them back. */
export const KEYBOARD_SAVE: SaveSchema<KeyLayout> = {
  key: 'hoof-and-yeet:fury:keyboard',
  version: 1,
  fresh: () => FACTORY_KEYS,
  parse,
  migrate: {},
};
