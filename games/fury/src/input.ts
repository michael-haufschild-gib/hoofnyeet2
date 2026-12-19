import type { ViewportInfo } from '../../../packages/core/src/index';
import type {
  ActionMap,
  ActionZone,
  PlatformInput,
  ZoneRect,
} from '../../../packages/platform/src/index';
import { furyControls, type FuryButton } from './controls';
import type { FuryAction } from './sim/def';

/** The left (0) or right (1) half of the screen, whichever way it is turned. */
function half(side: 0 | 1) {
  return (v: ViewportInfo): ZoneRect => {
    const width = v.width / 2;
    return [side * width, 0, width, v.height];
  };
}

function pad(action: FuryButton): ActionZone<FuryButton> {
  return {
    action,
    mousePrimary: true,
    rect(view) {
      const { x, y, w, h } = furyControls(view).pads[action];
      return [x, y, w, h];
    },
  };
}

/**
 * Anywhere in the fight, left and right clicks kick their own sides and the
 * wheel button spends the special. Primary clicks also press drawn controls.
 * Shoulder buttons kick independently and the bottom face button fires SPECIAL.
 * Fingers and pens can use the whole half-screen behind each kick button.
 */
export const FURY_INPUT: ActionMap<FuryAction> = {
  keys: {
    KeyA: 'L',
    KeyF: 'L',
    ArrowLeft: 'L',
    KeyD: 'R',
    KeyJ: 'R',
    KeyS: 'R',
    ArrowRight: 'R',
    KeyW: 'S',
    ArrowUp: 'S',
  },
  pad: { 0: 'S', 4: 'L', 5: 'R' },
  mouse: { 0: 'L', 1: 'S', 2: 'R' },
  zones: [
    pad('S'),
    pad('L'),
    pad('R'),
    { action: 'L', rect: half(0) },
    { action: 'R', rect: half(1) },
  ],
};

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
function choose(scope: HTMLElement, pressed: number) {
  const visible = [
    ...scope.querySelectorAll<HTMLButtonElement>('button:enabled'),
  ].filter((button) => button.getClientRects().length > 0);
  if (!visible.length) return;
  const active = scope.ownerDocument.activeElement;
  const index = visible.findIndex((button) => button === active);
  if (pressed & (PREVIOUS | NEXT)) {
    const forward = (pressed & NEXT) !== 0;
    const from = index < 0 && !forward ? 0 : index;
    visible[
      (from + (forward ? 1 : -1) + visible.length) % visible.length
    ]?.focus();
  } else if (pressed & CONFIRM) visible[Math.max(index, 0)]?.click();
}

function menu(scope: HTMLElement, pressed: number, dialog?: HTMLDialogElement) {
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
  if (pressed & (CONFIRM | PREVIOUS | NEXT)) choose(dialog ?? scope, pressed);
}

function routePad(root: HTMLElement, pressed: number) {
  if (!root.isConnected || !ownsPad(root)) return true;
  if (root.dataset.kilnPad === undefined) root.dataset.kilnPad = '';
  const dialogs = root.querySelectorAll<HTMLDialogElement>('dialog[open]');
  const top = dialogs[dialogs.length - 1];
  const pause = top
    ? null
    : root.querySelector<HTMLButtonElement>('button.fury-pause');
  if (!pause) menu(root, pressed, top);
  else if (pressed & START) pause.click();
  else return false;
  return true;
}

/**
 * Keep the page's controller connected while its gameplay map changes.
 * Only a live arena has a Pause button. Other screens, including the
 * delay before Again appears, consume all presses before they reach play.
 */
export function wireFuryPad(input: PlatformInput, root: HTMLElement | null) {
  if (!root) return undefined;
  const clear = () => {
    delete root.dataset.kilnPad;
  };
  const offGesture = input.onGesture((kind) => {
    if (kind === 'keydown' || kind === 'pointerdown') clear();
  });
  const offPad = input.onPad((pressed) => routePad(root, pressed));
  return () => {
    offPad();
    offGesture();
    clear();
  };
}
