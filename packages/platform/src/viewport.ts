/**
 * The ViewportPort on the game's container: its size, the device pixel
 * ratio and the safe area inside it, measured when something may have
 * changed them and published at most once per frame.
 */

import {
  type Insets,
  type Scope,
  signal,
  type SignalSource,
  type ViewportInfo,
  type ViewportPort,
} from '@kiln/core';
import type { WebFrames } from './frames.ts';

/** True when two viewports have the same size, ratio and insets. */
export function sameViewport(a: ViewportInfo, b: ViewportInfo): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.dpr === b.dpr &&
    a.safe.top === b.safe.top &&
    a.safe.right === b.safe.right &&
    a.safe.bottom === b.safe.bottom &&
    a.safe.left === b.safe.left
  );
}

/** `value` clamped into 0..`max`. */
function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), Math.max(max, 0));
}

/**
 * The part of the screen's safe-area insets `safe` (from the edges of a
 * `screenWidth` × `screenHeight` layout viewport) that falls inside `box`,
 * the container's rect in client px.
 */
export function insetsInside(
  safe: Insets,
  box: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>,
  screenWidth: number,
  screenHeight: number,
): Insets {
  return {
    top: clamp(safe.top - box.top, box.height),
    right: clamp(safe.right - (screenWidth - box.right), box.width),
    bottom: clamp(safe.bottom - (screenHeight - box.bottom), box.height),
    left: clamp(safe.left - box.left, box.width),
  };
}

/** A computed length in px, 0 for anything that is not one. */
function px(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * A viewport that `measure` reads on demand, and that subscribers hear at
 * most once per frame, at the frame after something poked it, and only
 * when it changed.
 */
export class ViewportWatch implements ViewportPort {
  private readonly current: SignalSource<ViewportInfo>;
  private readonly frames: WebFrames;
  private readonly measure: () => ViewportInfo;
  private waiting: (() => void) | null = null;

  /** A viewport measured by `measure` now and after each poke. */
  constructor(frames: WebFrames, measure: () => ViewportInfo) {
    this.frames = frames;
    this.measure = measure;
    this.current = signal(measure(), sameViewport);
  }

  /** The viewport now: measured afresh while a change waits for its frame. */
  get(): ViewportInfo {
    return this.waiting === null ? this.current.get() : this.measure();
  }

  subscribe(fn: (viewport: ViewportInfo) => void): () => void {
    return this.current.subscribe(fn);
  }

  /** Something may have changed the viewport: measure it at the next frame. */
  poke(): void {
    if (this.waiting !== null) return;
    this.waiting = this.frames.onFrame(() => {
      this.close();
      this.current.set(this.measure());
    }, 'measure');
  }

  /** Drops a measurement still waiting for its frame. */
  close(): void {
    this.waiting?.();
    this.waiting = null;
  }
}

/** The media query list the pixel ratio is watched through. */
type RatioQuery = Pick<
  MediaQueryList,
  'addEventListener' | 'removeEventListener'
>;

/** What the viewport reads from the page. */
export type ViewportPage = Pick<
  Window,
  | 'addEventListener'
  | 'removeEventListener'
  | 'devicePixelRatio'
  | 'innerWidth'
  | 'innerHeight'
> & {
  matchMedia(query: string): RatioQuery;
  getComputedStyle(
    element: HTMLElement,
  ): Pick<
    CSSStyleDeclaration,
    'paddingTop' | 'paddingRight' | 'paddingBottom' | 'paddingLeft'
  >;
  readonly visualViewport: Pick<
    VisualViewport,
    'addEventListener' | 'removeEventListener'
  > | null;
  readonly document: { createElement(tagName: 'div'): HTMLElement };
  readonly ResizeObserver: new (
    callback: () => void,
  ) => Pick<ResizeObserver, 'observe' | 'disconnect'>;
};

/** Makes the element whose padding reads the safe-area insets. */
function safeAreaProbe(
  page: ViewportPage,
  container: HTMLElement,
): HTMLElement {
  const probe = page.document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  const sides = ['top', 'right', 'bottom', 'left'];
  const style: readonly (readonly [string, string])[] = [
    ['position', 'fixed'],
    ['left', '0'],
    ['top', '0'],
    ['width', '0'],
    ['height', '0'],
    ['visibility', 'hidden'],
    ['pointer-events', 'none'],
    ...sides.map(
      (side) =>
        [`padding-${side}`, `env(safe-area-inset-${side}, 0px)`] as const,
    ),
  ];
  for (const [name, value] of style) probe.style.setProperty(name, value);
  container.append(probe);
  return probe;
}

/** The container's viewport now. */
function measureOf(
  page: ViewportPage,
  container: HTMLElement,
  probe: HTMLElement,
): () => ViewportInfo {
  return () => {
    const box = container.getBoundingClientRect();
    const computed = page.getComputedStyle(probe);
    const safe = {
      top: px(computed.paddingTop),
      right: px(computed.paddingRight),
      bottom: px(computed.paddingBottom),
      left: px(computed.paddingLeft),
    };
    return {
      width: box.width,
      height: box.height,
      dpr: page.devicePixelRatio,
      safe: insetsInside(safe, box, page.innerWidth, page.innerHeight),
    };
  };
}

/** Pokes `watch` whenever the device pixel ratio leaves its current value, until `scope` ends. */
function watchRatio(
  page: ViewportPage,
  watch: ViewportWatch,
  scope: Scope,
): void {
  let query: RatioQuery | null = null;
  const changed = () => {
    query?.removeEventListener('change', changed);
    query = page.matchMedia(`(resolution: ${page.devicePixelRatio}dppx)`);
    query.addEventListener('change', changed);
    watch.poke();
  };
  query = page.matchMedia(`(resolution: ${page.devicePixelRatio}dppx)`);
  query.addEventListener('change', changed);
  scope.onDispose(() => query?.removeEventListener('change', changed));
}

/**
 * The viewport of `container` until `scope` ends: watched through a
 * ResizeObserver on it, the window's and the visual viewport's resizes
 * (a rotation among them) and a media query on the pixel ratio.
 */
export function webViewport(
  container: HTMLElement,
  page: ViewportPage,
  frames: WebFrames,
  scope: Scope,
): ViewportPort {
  const probe = safeAreaProbe(page, container);
  const watch = new ViewportWatch(frames, measureOf(page, container, probe));
  const poke = () => watch.poke();
  const observer = new page.ResizeObserver(poke);
  observer.observe(container);
  page.addEventListener('resize', poke);
  page.visualViewport?.addEventListener('resize', poke);
  watchRatio(page, watch, scope);
  scope.onDispose(() => {
    observer.disconnect();
    page.removeEventListener('resize', poke);
    page.visualViewport?.removeEventListener('resize', poke);
    watch.close();
    probe.remove();
  });
  return watch;
}
