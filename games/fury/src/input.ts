import type {
  DeviceClass,
  Signal,
  SignalSource,
  ViewportInfo,
} from '../../../packages/core/src/index';
import type {
  ActionChords,
  ActionMap,
  ActionZone,
  PlatformInput,
  ZoneRect,
} from '../../../packages/platform/src/index';
import { demolitionPads, furyControls, type FuryButton } from './controls';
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
const PREVIOUS = (1 << 12) | (1 << 14);
const NEXT = (1 << 13) | (1 << 15);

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

type PadStroke = (key: FootPad, phase: 'down' | 'up') => void;
const drills = new WeakMap<HTMLDialogElement, PadStroke>();
const bindings = Object.entries(FURY_INPUT.pad ?? {}).flatMap(
  ([index, action]) => {
    const key = action === 'sDown' ? 'S' : action;
    if (key !== 'L' && key !== 'R' && key !== 'P' && key !== 'S') return [];
    return [{ mask: 1 << Number(index), key }];
  },
);
const playMask = bindings.reduce((mask, button) => mask | button.mask, 0);

/** Only the top rehearsal takes gameplay edges. The page continues polling a single controller map. */
export function bindPracticePad(dialog: HTMLDialogElement, send: PadStroke) {
  drills.set(dialog, send);
  return () => {
    if (drills.get(dialog) === send) drills.delete(dialog);
  };
}

function stroke(send: PadStroke, bits: number, phase: 'down' | 'up') {
  for (const { key, mask } of bindings) if (bits & mask) send(key, phase);
}

function drill(dialog: HTMLDialogElement, pressed: number, held: number) {
  const send = drills.get(dialog);
  if (!send) return false;
  stroke(send, ~held, 'up');
  const tapped = pressed & playMask;
  if (!tapped) return false;
  const action = (tapped & ~CONFIRM) !== 0;
  const special = dialog.querySelector<HTMLButtonElement>(
    'button[data-kick="S"]',
  );
  if (!special || (!action && dialog.ownerDocument.activeElement !== special))
    return false;
  special.focus({ preventScroll: true });
  stroke(send, tapped, 'down');
  return true;
}

function padStep(pressed: number) {
  if (pressed & NEXT) return 1;
  return pressed & PREVIOUS ? -1 : 0;
}

function menu(
  scope: HTMLElement,
  pressed: number,
  held: number,
  dialog?: HTMLDialogElement,
) {
  if (pressed & START) {
    if (dialog?.classList.contains('fury-paused'))
      dialog.querySelector<HTMLButtonElement>('button.fury-play')?.click();
    return;
  }
  if (pressed & BACK) {
    const back =
      dialog?.querySelector<HTMLButtonElement>('button.fury-back') ??
      dialog?.querySelector<HTMLButtonElement>('button.fury-play');
    back?.click();
    return;
  }
  if (dialog && drill(dialog, pressed, held)) return;
  if (pressed & (CONFIRM | PREVIOUS | NEXT))
    steerFuryMenu(dialog ?? scope, padStep(pressed));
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
  held: number,
  pad?: SignalSource<boolean>,
) {
  if (!root.isConnected || !ownsPad(root)) return true;
  if (pressed && root.dataset.kilnPad === undefined) {
    root.dataset.kilnPad = '';
    pad?.set(true);
  }
  const dialogs = root.querySelectorAll<HTMLDialogElement>('dialog[open]');
  const top = dialogs[dialogs.length - 1];
  const pause = top
    ? null
    : root.querySelector<HTMLButtonElement>('button.fury-pause');
  if (!pause) menu(root, pressed, held, top);
  else if (pressed & START) pause.click();
  else if (!pickLesson(root, pressed)) return false;
  return true;
}

/**
 * Keep the page's controller connected while its gameplay map changes.
 * Only a live arena has a Pause button. Other screens, including the
 * delay before Again appears, consume all presses before they reach play.
 */
export function wireFuryPad(
  input: PlatformInput,
  root: HTMLElement | null,
  pad?: SignalSource<boolean>,
) {
  if (!root) return undefined;
  const clear = () => {
    delete root.dataset.kilnPad;
    pad?.set(false);
  };
  const offGesture = input.onGesture((kind) => {
    if (kind === 'keydown' || kind === 'pointerdown') clear();
  });
  const offPad = input.onPad((pressed, held) =>
    routePad(root, pressed, held, pad),
  );
  return () => {
    offPad();
    offGesture();
    clear();
  };
}
