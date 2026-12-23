import type {
  DeviceClass,
  Signal,
  ViewportInfo,
} from '../../../packages/core/src/index';
import type {
  ActionChords,
  ActionMap,
  ActionZone,
  PadChange,
  PlatformInput,
  ZoneRect,
} from '../../../packages/platform/src/index';
import { demolitionPads, furyControls, type FuryButton } from './controls';
import type { FuryKeyboard } from './keyboard';
import type { FuryAction } from './sim/def';
import type { FootPad } from './sim/types/footwork';
import { CHORD_MS, PRESS_MS } from './sim/footwork';
import { FACTORY_KEYS, KEY_ROWS, type KeyLayout } from './save/keyboard';

/** A quick lift inside a two-thumb pair is legal. Input time decides both limits. */
export const FURY_CHORDS: ActionChords<FuryAction> = {
  gapMs: CHORD_MS,
  roll: true,
  sequenceMs: PRESS_MS,
  pairs: [
    ['L', 'R', { key: 'R', held: 'L' }],
    ['R', 'L', { key: 'L', held: 'R' }],
    ['P', 'R', { key: 'R', held: 'P' }],
    ['R', 'P', { key: 'P', held: 'R' }],
    ['P', 'sDown', { key: 'S', held: 'P' }],
    ['sDown', 'P', { key: 'P', held: 'S' }],
  ],
  release: [['sDown', 'sUp']],
  cancel: 'cancel',
};

/** The left (0) or right (1) half of the screen, whichever way it is turned. */
function half(side: 0 | 1) {
  return (v: ViewportInfo): ZoneRect => {
    const width = v.width / 2;
    return [side * width, 0, width, v.height];
  };
}

function pad(
  action: FuryButton,
  device: DeviceClass,
  power: () => boolean,
): ActionZone<FuryAction> {
  return {
    action: action === 'S' ? 'sDown' : action,
    mousePrimary: true,
    rect(view) {
      const { x, y, w, h } = furyControls(view, device, power()).pads[action];
      return [x, y, w, h];
    },
  };
}

/** Play and rehearsal both resolve physical codes before interpreting holds and chords. */
export function keyboardActions(layout: KeyLayout) {
  const keys: Record<string, FuryAction> = {};
  for (const pad of KEY_ROWS)
    for (const key of layout[pad]) keys[key.code] = pad === 'S' ? 'sDown' : pad;
  return keys;
}

/** The wheel and its button are independent, including on a paused remap. */
export function mouseActions(layout: KeyLayout) {
  const mouse: Record<number, FuryAction> & { wheel?: FuryAction } = {};
  for (const pad of KEY_ROWS)
    mouse[layout.mouse[pad]] = pad === 'S' ? 'sDown' : pad;
  return mouse;
}

function enabledMouse(layout?: KeyLayout) {
  if (!layout || layout.mouse === FACTORY_KEYS.mouse) return FURY_INPUT.mouse;
  return mouseActions(layout);
}

/**
 * Anywhere in the fight, left and right clicks kick their own sides and the
 * wheel button spends the special. Primary clicks also press drawn controls.
 * Shoulders kick, left trigger is POWER, bottom face is SPECIAL.
 * Fingers and pens can use the whole half-screen behind each kick button.
 */
export const FURY_INPUT: ActionMap<FuryAction> = {
  chords: FURY_CHORDS,
  pause: ['Escape'],
  keys: keyboardActions(FACTORY_KEYS),
  pad: { 0: 'sDown', 4: 'L', 5: 'R', 6: 'P' },
  mouse: mouseActions(FACTORY_KEYS),
  zones: zones('mobile'),
};

function zones(
  device: DeviceClass,
  power = () => true,
): ActionZone<FuryAction>[] {
  return [
    pad('S', device, power),
    pad('P', device, power),
    pad('L', device, power),
    pad('R', device, power),
    { action: 'L', mousePrimary: false, rect: half(0) },
    { action: 'R', mousePrimary: false, rect: half(1) },
  ];
}

/**
 * The platform binds zones once and reads their rectangles on contact. Giving the
 * two joined keys first refusal keeps held presses and their release stamps intact.
 */
export function furyRunInput(
  demolishing: () => boolean,
  device: DeviceClass = 'mobile',
  keyboard?: Signal<KeyLayout>,
  power = () => true,
): ActionMap<FuryAction> {
  const boot = (action: 'L' | 'R'): ActionZone<FuryAction> => ({
    action,
    mousePrimary: true,
    rect(view) {
      if (!demolishing()) return [0, 0, 0, 0];
      const { x, y, w, h } = demolitionPads(furyControls(view, device))[action];
      return [x, y, w, h];
    },
  });
  return {
    ...FURY_INPUT,
    chords: { ...FURY_CHORDS, active: () => power() && !demolishing() },
    // The host binds again on Resume, cancelling any physical overlap from before Pause.
    get keys() {
      return keyboard ? keyboardActions(keyboard.get()) : FURY_INPUT.keys;
    },
    get mouse() {
      return enabledMouse(keyboard?.get());
    },
    enabled: (action) => action !== 'P' || power(),
    // The wreck's two pedals cover the four-slot bank. A wide SPECIAL would bridge their gap.
    zones: [
      boot('L'),
      boot('R'),
      ...zones(device, () => demolishing() || power()),
    ],
  };
}

// Standard layout. Keep the D-pad free for menus so opposite kicks can land together.
const CONFIRM = 1 << 0;
const BACK = 1 << 1;
const START = 1 << 9;
const UP = 1 << 12;
const DOWN = 1 << 13;
const LEFT = 1 << 14;
const RIGHT = 1 << 15;
const PREVIOUS = UP | LEFT;
const NEXT = DOWN | RIGHT;

function ownsPad(root: HTMLElement) {
  const doc = root.ownerDocument;
  const active = doc.activeElement;
  if (active && active !== doc.body) return root.contains(active);
  return doc.querySelector('main.fury') === root;
}

/** Native focus follows button order, even when a perk disappears or a bribe closes. */
export function steerFuryMenu(scope: HTMLElement, direction: -1 | 0 | 1) {
  const visible = [
    ...scope.querySelectorAll<HTMLButtonElement>('button:enabled'),
  ].filter((button) => button.getClientRects().length > 0);
  if (!visible.length) return;
  const active = scope.ownerDocument.activeElement;
  const index = visible.findIndex((button) => button === active);
  if (direction) {
    const from = index < 0 && direction < 0 ? 0 : index;
    visible[(from + direction + visible.length) % visible.length]?.focus();
  } else {
    // The award precedes the cards. An unsteered A still takes the first prize.
    const first = visible.find((button) =>
      button.classList.contains('fury-perk'),
    );
    (visible[index] ?? first ?? visible[0])?.click();
  }
}

type PadStroke = (
  key: FootPad,
  phase: 'down' | 'up' | 'cancel',
  contact: string,
  atMs: number,
) => void;
const drills = new WeakMap<HTMLDialogElement, PadStroke>();
const bindings = Object.entries(FURY_INPUT.pad ?? {}).flatMap(
  ([index, action]) => {
    const key = action === 'sDown' ? 'S' : action;
    if (key !== 'L' && key !== 'R' && key !== 'P' && key !== 'S') return [];
    return [{ mask: 1 << Number(index), key }];
  },
);

/** Only the top rehearsal takes gameplay edges. The page continues polling a single controller map. */
export function bindPracticePad(dialog: HTMLDialogElement, send: PadStroke) {
  drills.set(dialog, send);
  return () => {
    if (drills.get(dialog) === send) drills.delete(dialog);
  };
}

function stroke(
  send: PadStroke,
  sample: PadChange,
  phase: 'down' | 'up' | 'cancel',
) {
  const bits = phase === 'down' ? sample.pressed : sample.released;
  for (const { key, mask } of bindings)
    if (bits & mask) send(key, phase, 'pad' + sample.index + key, sample.atMs);
}

function drill(
  dialog: HTMLDialogElement,
  pressed: number,
  changes: readonly PadChange[],
) {
  const send = drills.get(dialog);
  if (!send) return false;
  // Match live dispatch. All lifts precede downs, even when a shortcut takes the sample.
  for (const change of changes)
    stroke(send, change, change.cancelled ? 'cancel' : 'up');
  if (pressed & (START | BACK)) return false;
  for (const change of changes) stroke(send, change, 'down');
  return true;
}

function padStep(pressed: number) {
  if (pressed & NEXT) return 1;
  return pressed & PREVIOUS ? -1 : 0;
}

interface MenuPad {
  pause?: () => void;
  dial?: (change: number | 'play') => void;
}

const menus = new WeakMap<HTMLElement, MenuPad>();

/** A tray or ticket owns its shortcuts only while it is the top screen on this page. */
export function bindFuryMenuPad(node: HTMLElement | null, shortcuts: MenuPad) {
  const scope = node?.closest<HTMLElement>('dialog, main.fury');
  if (!scope) return undefined;
  menus.set(scope, shortcuts);
  return () => {
    if (menus.get(scope) === shortcuts) menus.delete(scope);
  };
}

function turnDial(pressed: number, dial: NonNullable<MenuPad['dial']>) {
  if (pressed & RIGHT) dial(1);
  else if (pressed & LEFT) dial(-1);
  else if (pressed & UP) dial(10);
  else if (pressed & DOWN) dial(-10);
  else if (pressed & (1 << 5)) dial(50);
  else if (pressed & (1 << 4)) dial(-50);
  else if (pressed & CONFIRM) dial('play');
}

function readSheet(dialog: HTMLDialogElement, pressed: number) {
  if (!(pressed & (UP | DOWN))) return false;
  if (
    dialog.dataset.poster !== 'Gear' &&
    !dialog.classList.contains('fury-sheet')
  )
    return false;
  // Leave a few lines in common under the sticky header when a row spans two pages.
  const header = dialog.querySelector('header')?.offsetHeight ?? 0;
  const step = Math.max(1, Math.floor((dialog.clientHeight - header) * 0.8));
  dialog.scrollTop += pressed & DOWN ? step : -step;
  return true;
}

function togglePause(dialog?: HTMLDialogElement, shortcuts?: MenuPad) {
  if (dialog?.classList.contains('fury-paused'))
    dialog.querySelector<HTMLButtonElement>('button.fury-play')?.click();
  else shortcuts?.pause?.();
}

function menu(
  scope: HTMLElement,
  pressed: number,
  changes: readonly PadChange[],
  dialog?: HTMLDialogElement,
) {
  const owner = dialog ?? scope;
  const shortcuts = menus.get(owner);
  if (dialog && drill(dialog, pressed, changes)) return;
  if (pressed & START) return togglePause(dialog, shortcuts);
  if (pressed & BACK) {
    const back =
      dialog?.querySelector<HTMLButtonElement>('button.fury-back') ??
      dialog?.querySelector<HTMLButtonElement>('button.fury-play');
    back?.click();
    return;
  }
  if (shortcuts?.dial) return turnDial(pressed, shortcuts.dial);
  if (dialog && readSheet(dialog, pressed)) return;
  if (pressed & (CONFIRM | PREVIOUS | NEXT))
    steerFuryMenu(owner, padStep(pressed));
}

// An attack held into a verdict must never open the lesson. First ask for it with the D-pad.
function pickLesson(root: HTMLElement, pressed: number) {
  if (!(pressed & (PREVIOUS | NEXT | CONFIRM))) return false;
  const note = root.querySelector<HTMLButtonElement>('button.fury-unlock');
  if (!note) return false;
  if (pressed & (PREVIOUS | NEXT)) note.focus();
  else if (note === root.ownerDocument.activeElement) note.click();
  return true;
}

function routePad(
  root: HTMLElement,
  pressed: number,
  changes: readonly PadChange[],
) {
  const dialogs = root.querySelectorAll<HTMLDialogElement>('dialog[open]');
  const top = dialogs[dialogs.length - 1];
  const pause = top
    ? null
    : root.querySelector<HTMLButtonElement>('button.fury-pause');
  if (!pause) menu(root, pressed, changes, top);
  else if (pressed & START) pause.click();
  else if (!pickLesson(root, pressed)) return false;
  return true;
}

// Several pads can change together. Use the latest down, keeping slot order on a tie.
function latestPad(changes: readonly PadChange[]) {
  let source: PadChange | undefined;
  for (const change of changes)
    if (change.pressed && (!source || change.atMs > source.atMs))
      source = change;
  return source;
}

function padPrompts(root: HTMLElement, pad?: FuryKeyboard['pad']) {
  let owner: number | undefined;
  function clear() {
    owner = undefined;
    delete root.dataset.kilnPad;
    pad?.set(false);
  }
  return {
    clear,
    disconnect(changes: readonly PadChange[]) {
      for (const change of changes)
        if (change.cancelled && change.index === owner) clear();
    },
    show(changes: readonly PadChange[]) {
      const source = latestPad(changes);
      owner = source?.index;
      root.dataset.kilnPad ??= '';
      pad?.set(source?.legend ?? 'standard');
    },
  };
}

/**
 * Keep the page's controller connected while its gameplay map changes.
 * Only a live arena has a Pause button. Other screens, including the
 * delay before Again appears, consume all presses before they reach play.
 */
export function wireFuryPad(
  input: PlatformInput,
  root: HTMLElement | null,
  pad?: FuryKeyboard['pad'],
) {
  if (!root) return undefined;
  const prompts = padPrompts(root, pad);
  const offGesture = input.onGesture((kind) => {
    if (kind === 'keydown' || kind === 'pointerdown') prompts.clear();
  });
  const offPad = input.onPad((pressed, _held, changes) => {
    prompts.disconnect(changes);
    if (!root.isConnected || !ownsPad(root)) return true;
    if (pressed) prompts.show(changes);
    return routePad(root, pressed, changes);
  });
  return () => {
    offPad();
    offGesture();
    prompts.clear();
  };
}
