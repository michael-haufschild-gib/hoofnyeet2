/**
 * The page's host slot. It lives in this module's HMR data, so a re-run of
 * this module (an edit under packages/react, or one that propagates up
 * through it) finds the host it made instead of making a second renderer
 * and audio context beside the first.
 */

import type { Host, PreparedHost } from '@kiln/host';
import { type HostSlot, keptSlot } from './host-slot.ts';

/** What useHost gives: null while the page's host boots, 'unsupported' when the page cannot run it (no WebGL2), else the host. */
export type PageHost<T extends Host | PreparedHost = Host> =
  | T
  | 'unsupported'
  | null;

/**
 * The page's one host and its container, a div the slot makes and
 * GameViewport places: the host outlives every component that shows it.
 */
export const pageSlot: HostSlot<HTMLElement, Host | PreparedHost> = keptSlot(
  import.meta.hot?.data,
  () => document.createElement('div'),
);
