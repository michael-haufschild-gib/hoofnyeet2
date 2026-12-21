/**
 * The hooks: useHost holds the page's host, useSignal and useGame read a
 * run's watched values through useSyncExternalStore, useCommand sends a
 * run its on-screen commands.
 */

import type { Signal } from '@kiln/core';
import type { Host, PreparedHost } from '@kiln/host';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { HostMaker, SlotState } from './host-slot.ts';
import { type PageHost, pageSlot } from './page.ts';

/** What useHost gives for a slot state; a failure is thrown, for the nearest error boundary. */
function pageHostOf(
  state: SlotState<Host | PreparedHost>,
): PageHost<Host | PreparedHost> {
  switch (state.kind) {
    case 'ready':
      return state.host;
    case 'unsupported':
      return 'unsupported';
    case 'failed':
      throw state.error;
    case 'idle':
    case 'booting':
      return null;
  }
}

/**
 * The page's one host, made by `create` in a container the slot makes (pass
 * it to createHost and to webPlatform) once the first component holding it
 * mounts, and disposed when the last one unmounts for good. Remounts within
 * a turn (StrictMode, Fast Refresh) and HMR re-running this package's
 * modules keep it, so `create` runs once per page while something holds
 * the host: a changed `create` takes effect only after a reload. Null
 * while it boots; a `create` that rejects throws from here, for an error
 * boundary.
 */
export function useHost(create: HostMaker<HTMLElement, Host>): PageHost {
  const host = usePageHost(create);
  if (host && host !== 'unsupported' && 'activate' in host)
    throw new Error('[AGENT FIX]: This page already uses usePreparedHost.');
  return host;
}

/** Reserve the same page slot before its first renderer, for a title with its own presentation. */
export function usePreparedHost(
  create: HostMaker<HTMLElement, PreparedHost>,
): PageHost<PreparedHost> {
  const host = usePageHost(create);
  if (host && host !== 'unsupported' && !('activate' in host))
    throw new Error('[AGENT FIX]: This page already uses useHost.');
  return host;
}

function usePageHost(create: HostMaker<HTMLElement, Host | PreparedHost>) {
  const state = useSyncExternalStore(
    pageSlot.subscribe,
    pageSlot.get,
    pageSlot.get,
  );
  useEffect(() => pageSlot.hold(create), [create]);
  return pageHostOf(state);
}

/** Unsubscribes nothing: there is no signal to watch. */
function unwatched(): void {}

/** Subscribes React's `changed` to `source`, or to nothing without one. */
function watching(source: Signal<unknown> | null) {
  return (changed: () => void): (() => void) =>
    source === null ? unwatched : source.subscribe(changed);
}

/**
 * The current value of `source` (a run's status, screen or save), and a
 * render whenever it changes; null without a source, so a component can
 * call it before it has a run.
 */
export function useSignal<T>(source: Signal<T> | null): T | null {
  const subscribe = useMemo(() => watching(source), [source]);
  const read = useCallback(
    () => (source === null ? null : source.get()),
    [source],
  );
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * A reader of `pick` over `read()` that picks again only when `read()`
 * gives another value (Object.is), so a pick that builds an object hands
 * React the same one until the snapshot changes; null while `read()` is
 * null.
 */
export function pickedReader<U, T>(
  read: () => U | null,
  pick: (value: U) => T,
): () => T | null {
  let memo: { readonly from: U | null; readonly picked: T | null } | null =
    null;
  return () => {
    const from = read();
    if (memo !== null && Object.is(memo.from, from)) return memo.picked;
    memo = { from, picked: from === null ? null : pick(from) };
    return memo.picked;
  };
}

/**
 * What `pick` takes from a run's UI snapshot (Run.ui, from GameDef.ui),
 * rendered again whenever the host publishes a new snapshot; null until the
 * run has one, and without a run. GameDef.ui returns its previous snapshot
 * while nothing shown changed, so a component renders only when its screen
 * does. Typed by the snapshot, so it infers from any Run.
 */
export function useGame<U, T>(
  run: { readonly ui: Signal<U | null> } | null,
  pick: (ui: U) => T,
): T | null {
  const ui = run === null ? null : run.ui;
  const subscribe = useMemo(() => watching(ui), [ui]);
  const read = useMemo(
    () => pickedReader(() => (ui === null ? null : ui.get()), pick),
    [ui, pick],
  );
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * A stable function sending a run an on-screen command (Run.command:
 * untimed, it lands on the next frame's tick); it does nothing while there
 * is no run. Typed by the command, so it infers from any Run.
 */
export function useCommand<C>(
  run: { command(c: C): void } | null,
): (c: C) => void {
  return useCallback(
    (c: C) => {
      run?.command(c);
    },
    [run],
  );
}
