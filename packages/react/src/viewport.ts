/**
 * GameViewport: where the page's host draws in the React tree.
 */

import type { PreparedHost } from '@kiln/host';
import {
  createElement,
  type ReactElement,
  useLayoutEffect,
  useState,
} from 'react';
import { type PageHost, pageSlot } from './page.ts';

/** What GameViewport shows, and the class of the host's container. */
export interface GameViewportProps {
  /** What useHost gave; the box stays empty until it is the host. */
  readonly host: PageHost | PreparedHost;
  /**
   * The class of the host's container: the element the platform measures
   * and takes presses on, and the canvas fills. Give it a definite size
   * (say, `position: fixed; inset: 0`): the canvas has none of its own.
   */
  readonly className?: string;
}

/** The container of `host`, or null while there is no host; throws for a host useHost did not give. */
function containerOf(host: PageHost | PreparedHost): HTMLElement | null {
  if (host === null || host === 'unsupported') return null;
  const container = pageSlot.containerOf(host);
  if (container === null)
    throw new Error(
      "[AGENT FIX]: GameViewport shows the page's host as useHost gave it; pass that value, not a host made elsewhere.",
    );
  return container;
}

/** Moves `container` into `box`; the returned function moves it out again, unless something else took it meanwhile. */
function adopt(box: HTMLElement, container: HTMLElement): () => void {
  box.appendChild(container);
  return () => {
    if (container.parentNode === box) box.removeChild(container);
  };
}

/** Gives `container` the class `className`, and no other. */
function dress(container: HTMLElement, className: string): void {
  container.className = className;
}

/**
 * A box (`data-kiln-viewport`) holding the host's container, moved in
 * when the box mounts and out when it unmounts. The container is the
 * host's, not React's, so the renderer, its canvas and the platform's
 * listeners outlive the box: a screen change or a remount moves it, and
 * nothing is made again. Show one GameViewport at a time; the last one
 * mounted holds the container.
 */
export function GameViewport({
  host,
  className = '',
}: GameViewportProps): ReactElement {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const container = containerOf(host);
  useLayoutEffect(() => {
    if (box === null || container === null) return;
    return adopt(box, container);
  }, [box, container]);
  useLayoutEffect(() => {
    if (container !== null) dress(container, className);
  }, [container, className]);
  return createElement('div', { ref: setBox, 'data-kiln-viewport': '' });
}
