/**
 * Which pressed or focused elements own their input: a press or key there
 * belongs to the page's UI, not to the game.
 */

/** Elements that take every key while focused: text fields and their kin. */
const EDITABLE = [
  'input',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
  '[role="searchbox"]',
  '[role="combobox"]',
  '[role="spinbutton"]',
  '[role="slider"]',
].join(', ');

/** Elements a press activates, and that Enter or Space activate while focused. */
const CONTROLS = [
  'button',
  'a[href]',
  'summary',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
].join(', ');

/** The keys a focused control answers to. */
const ACTIVATION_KEYS = new Set(['Enter', 'NumpadEnter', 'Space']);

/** True when `target` is, or sits inside, an element matching `selector`. */
function within(target: EventTarget | null, selector: string): boolean {
  if (target === null) return false;
  const closest: unknown = Reflect.get(target, 'closest');
  if (typeof closest !== 'function') return false;
  const found: unknown = Reflect.apply(closest, target, [selector]);
  return found !== null && found !== undefined;
}

/**
 * A menu marked data-kiln-arrows leaves arrow keys to native navigation.
 * The same applies before a game binds the arrow.
 */
export function usesNativeArrow(
  target: EventTarget | null,
  code: string,
  mapped: boolean,
): boolean {
  return (
    code.startsWith('Arrow') &&
    (!mapped || within(target, '[data-kiln-arrows]'))
  );
}

/** True when a press on `target` belongs to a control or field of the page's UI. */
export function isControl(target: EventTarget | null): boolean {
  return within(target, `${CONTROLS}, ${EDITABLE}`);
}

/**
 * True when the focused `target` takes the key `code` itself: a field
 * takes every key, a control its Enter and Space, an open dialog its Escape.
 */
export function ownsKey(target: EventTarget | null, code: string): boolean {
  if (within(target, EDITABLE)) return true;
  if (code === 'Escape' && within(target, 'dialog[open]')) return true;
  return ACTIVATION_KEYS.has(code) && within(target, CONTROLS);
}
