import {
  signal,
  type SignalSource,
  type KvWrite,
} from '../../../packages/core/src/index';
import {
  openStore,
  type PadChange,
  type Platform,
  type SaveStore,
} from '../../../packages/platform/src/index';
import type { FootPad } from './sim/types/footwork';
import {
  FACTORY_KEYS,
  KEY_ROWS,
  KEYBOARD_SAVE,
  sameKeyboard,
  type BoundKey,
  type KeyLayout,
  type MouseBinding,
} from './save/keyboard';

/** A specific position in the list of keys accepted for one action. */
export interface KeySlot {
  readonly pad: FootPad;
  readonly index: number;
}

function findSlot(layout: KeyLayout, code: string) {
  for (const pad of KEY_ROWS) {
    const index = layout[pad].findIndex((key) => key.code === code);
    if (index >= 0) return { pad, index };
  }
  return undefined;
}

function replace(layout: KeyLayout, slot: KeySlot, next: BoundKey): KeyLayout {
  const row = layout[slot.pad].map((key, i) => (i === slot.index ? next : key));
  return { ...layout, [slot.pad]: row };
}

/** Preview the whole exchange so declining it cannot orphan an action or change its label. */
export function keyChange(layout: KeyLayout, slot: KeySlot, next: BoundKey) {
  const previous = layout[slot.pad][slot.index];
  if (!previous) throw new RangeError('No key in this slot');
  const occupied =
    previous.code === next.code ? undefined : findSlot(layout, next.code);
  const keys = replace(layout, slot, next);
  return {
    keys: occupied ? replace(keys, occupied, previous) : keys,
    occupied,
  };
}

/** Swap just the two mouse inputs. The keyboard slots never participate. */
export function mouseChange(
  layout: KeyLayout,
  pad: FootPad,
  value: MouseBinding,
) {
  const occupied = KEY_ROWS.find(
    (key) => key !== pad && layout.mouse[key] === value,
  );
  const mouse = { ...layout.mouse };
  if (occupied) mouse[occupied] = mouse[pad];
  mouse[pad] = value;
  return { keys: { ...layout, mouse }, occupied };
}

function button(position: string, short: string, cap = short) {
  const spoken = cap.replace(' / ', ' or ').replace('✕', 'Cross');
  return { position, short, cap, spoken };
}

const NUMBERED = {
  L: button('Left shoulder', 'L1'),
  P: button('Left trigger', 'L2'),
  R: button('Right shoulder', 'R1'),
};
const LETTERS = {
  S: button('Bottom face', 'A'),
  back: 'B',
  backName: 'B',
  pause: 'Menu',
};

/** Deck combines numbered shoulders with lettered face buttons. Only the last press chooses a guide. */
export const PAD_GUIDES = {
  standard: {
    L: button('Left shoulder', 'LB', 'LB / L1'),
    P: button('Left trigger', 'LT', 'LT / L2'),
    S: button('Bottom face', 'A', 'A / ✕'),
    R: button('Right shoulder', 'RB', 'RB / R1'),
    back: 'B',
    backName: 'B or Circle',
    pause: 'Start',
  },
  xbox: {
    ...LETTERS,
    L: button('Left shoulder', 'LB'),
    P: button('Left trigger', 'LT'),
    R: button('Right shoulder', 'RB'),
  },
  deck: { ...NUMBERED, ...LETTERS },
  playstation: {
    ...NUMBERED,
    S: button('Bottom face', '✕'),
    back: '○',
    backName: 'Circle',
    pause: 'Options',
  },
};

type Guide = 'standard' | NonNullable<PadChange['legend']>;

/** A page owns one keyboard. A write in a different tab cannot retarget a held key here. */
export class FuryKeyboard {
  readonly layout: SignalSource<KeyLayout> = signal(FACTORY_KEYS);
  readonly pad = signal<Guide | false>(false);
  private store?: SaveStore<KeyLayout>;

  /** Keep controller prompts independent of the desktop player's physical layout. */
  get legend() {
    const guide = this.pad.get();
    if (!guide) return this.layout.get();
    return guide === 'standard' ? FACTORY_KEYS : PAD_GUIDES[guide];
  }

  /** Load local controls independently of the campaign or its current owner. */
  open({
    deviceClass,
    kv,
    lifecycle,
  }: Pick<Platform, 'deviceClass' | 'kv' | 'lifecycle'>) {
    if (deviceClass !== 'desktop') return undefined;
    const store = openStore(KEYBOARD_SAVE, kv, lifecycle);
    this.store = store;
    this.layout.set(store.read());
    return () => {
      store.close();
      if (this.store === store) this.store = undefined;
    };
  }

  /** Even with storage disabled the new bindings last through this page's runs and retries. */
  save(keys: KeyLayout): KvWrite {
    const status = this.store?.commit(() => keys) ?? 'blocked';
    this.layout.set(sameKeyboard(keys, FACTORY_KEYS) ? FACTORY_KEYS : keys);
    return status;
  }
}
