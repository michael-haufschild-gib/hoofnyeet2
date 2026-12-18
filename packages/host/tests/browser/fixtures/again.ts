import type { FixtureMount } from '../../../../testkit/src/index.ts';
import { metronomeOnPage, PAGE_LEVEL } from '../page-host.ts';

/** A button after `root` that calls `act` from its click handler, inside the gesture. */
function button(root: HTMLElement, label: string, act: () => void): void {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.addEventListener('click', act);
  root.after(element);
}

/** Dispatches a back-forward `type` on the window, as the browser does on leaving and coming back. */
function transition(type: 'pagehide' | 'pageshow'): void {
  window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
}

/** The CSS size of `canvas` as Pixi set it, as "width × height". */
function cssSize(canvas: HTMLCanvasElement): string {
  return `${canvas.style.width} × ${canvas.style.height}`;
}

/**
 * The metronome on the real page (metronomeOnPage: webPlatform's keys,
 * pointers, visibility and frames, the WebGL2 render host, Web Audio),
 * made in a container out of the page that joins `root` once the host is
 * ready, as @kiln/react's slot and GameViewport place theirs. Resume and
 * Again are buttons beside the container, so the spec presses them as a
 * player would and audio resumes inside their click; leave() and back()
 * are a persisted pagehide and pageshow.
 */
const mount: FixtureMount = async (root) => {
  const container = document.createElement('div');
  const { host, run } = await metronomeOnPage(container);
  const canvas = host.render.canvas;
  const booted = cssSize(canvas);
  root.append(container);
  button(root, 'Again', () => run.restart(PAGE_LEVEL));
  button(root, 'Resume', () => run.resume());
  const context = host.audio.device.context;
  return {
    booted: () => booted,
    drawn: () => cssSize(canvas),
    status: () => run.status.get(),
    screen: () => run.screen.get(),
    taps: () => run.log().inputs.map(([, lane]) => lane),
    tick: () => run.log().end,
    audio: () => host.audio.device.state,
    leave: () => transition('pagehide'),
    back: () => transition('pageshow'),
    devices: () => ({
      canvases: document.querySelectorAll('canvas').length,
      sameCanvas: container.querySelector('canvas') === canvas,
      sameAudio: host.audio.device.context === context,
      gpu: host.render.state,
    }),
  };
};

export default mount;
