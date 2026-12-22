import type { Side } from './footwork';

interface Boxer {
  kind: 'box';
  move: 'jab' | 'cross' | 'low' | 'upper' | 'chin';
  counters: number;
}

interface Hatch {
  kind: 'hatch';
  move: 'open' | 'door' | 'jammed' | 'closed';
  sent: number;
}

interface Wheel {
  kind: 'wheel';
  move: 'roll' | 'slow' | 'stall' | 'reverse' | 'reset';
  taps: number;
}

interface Tower {
  kind: 'tower';
  move: 'carry' | 'brace' | 'drop' | 'chair';
  lean: Side | 0;
  tier: number;
}

interface Suit {
  kind: 'suit';
  move: 'left' | 'right' | 'bare';
  left: boolean;
  right: boolean;
}

interface Cart {
  kind: 'cart';
  move: 'roll' | 'steal' | 'spill' | 'reset';
  taps: number;
}

interface Pan {
  kind: 'pan';
  move: 'swing' | 'flip';
  flips: number;
  flipped?: number;
}

interface Second {
  kind: 'second';
  move: 'hold' | 'catch' | 'slip' | 'solo';
}

/** Physical routine mounted on an actual boss. All clocks use simulation seconds. */
export type BossBout = (
  | Boxer
  | Hatch
  | Wheel
  | Tower
  | Suit
  | Cart
  | Pan
  | Second
) & {
  /** Start of the current action, including recoil or an interrupted throw. */
  changed: number;
  /** Most recent hoof counter, negative until the first one lands. */
  hit: number;
  /** End of a harmless opening at the chin, exposed support or handle. */
  free?: number;
  /** The counter has already shaken out this act’s one loose prop. */
  dislodged?: true;
};
