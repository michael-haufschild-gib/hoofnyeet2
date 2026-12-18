/**
 * The reducer tables' shared rows: a running state to vary, a row's shape,
 * and the effects most rows hold.
 */

import {
  type HostCommand,
  type HostEffect,
  hostReducer,
  type HostState,
  INITIAL_HOST,
  type PlatformEvent,
} from '../../src/index.ts';

/** A running run, unpaused on a visible page, with `over` changed. */
export function at(over: Partial<HostState> = {}): HostState {
  return { ...INITIAL_HOST, phase: 'running', ...over };
}

/** One row: a label, the state before, the event, the state after and the effects in order. */
export type Row = readonly [
  label: string,
  from: HostState,
  event: PlatformEvent | HostCommand,
  to: HostState,
  effects: readonly HostEffect[],
];

/**
 * A table's rows as the reducer gives them and as they are written: each
 * label with the state and effects `from` leads to on `event`.
 */
export function table(rows: readonly Row[]): [got: unknown[], want: unknown[]] {
  return [
    rows.map(([label, from, event]) => [label, hostReducer(from, event)]),
    rows.map(([label, , , to, effects]) => [label, [to, effects]]),
  ];
}

export const SUSPEND = { type: 'audio', to: 'suspend' } as const;
export const WAKE = { type: 'audio', to: 'resume' } as const;
export const FLUSH = { type: 'flush' } as const;
