/**
 * @kiln/react: the page's host and its runs in React (design §3.10). Layer
 * 5 over @kiln/core, @kiln/host and React; never pixi.js, and no device of
 * its own: the host owns the renderer, the audio and the page's listeners.
 *
 * - useHost, usePreparedHost, PageHost: the page's one host, made once by the caller's
 *   create (createHost over webPlatform, in the container it is given) and
 *   kept across StrictMode's second mount, Fast Refresh and HMR re-runs
 *   even if the first screen reserves a PreparedHost
 *   (import.meta.hot.data); disposed once nothing holds it.
 * - GameViewport, GameViewportProps: where the host draws in the tree; it
 *   moves the host's container in and out, so the canvas and the listeners
 *   outlive every screen that shows them.
 * - useSignal: a run's status, screen or save, as React state.
 * - useGame: what a pick takes from the run's UI snapshot (GameDef.ui),
 *   rendered again only when the host publishes a new one.
 * - useCommand: a stable function sending the run on-screen commands.
 *
 * Run.pause, Run.resume and Run.restart (Again) are called on the run
 * itself, from the gesture's handler, as audio resumes inside it.
 */

export { type PageHost } from './page.ts';
export {
  useCommand,
  useGame,
  useHost,
  usePreparedHost,
  useSignal,
} from './hooks.ts';
export { GameViewport, type GameViewportProps } from './viewport.ts';
