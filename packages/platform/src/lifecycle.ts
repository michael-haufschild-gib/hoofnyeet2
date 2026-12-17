/**
 * The LifecyclePort on the page's own events: the document's visibility,
 * the window's focus, and pagehide and pageshow for the back-forward cache.
 */

import type {
  LifecycleEvent,
  LifecyclePort,
  Scope,
  Visibility,
} from '@kiln/core';
import { Listeners } from './listeners.ts';

/** What the lifecycle reads: window's events and the document's visibility. */
export type LifecyclePage = Pick<
  Window,
  'addEventListener' | 'removeEventListener'
> & {
  readonly document: Pick<
    Document,
    'visibilityState' | 'addEventListener' | 'removeEventListener'
  >;
};

/** The document's own visibility, read now. */
function documentVisibility(page: LifecyclePage): Visibility {
  return page.document.visibilityState === 'hidden' ? 'hidden' : 'visible';
}

/**
 * The page's lifecycle, until `scope` ends. Visibility is the document's,
 * except that pagehide hides the page and a pageshow from the back-forward
 * cache ('restored') shows it, whatever order the engine fires
 * visibilitychange in around them; a visibilitychange that leaves the
 * visibility as it was is not reported. A pageshow that is a fresh load is
 * not reported either.
 */
export function webLifecycle(page: LifecyclePage, scope: Scope): LifecyclePort {
  const listeners = new Listeners<[LifecycleEvent]>('lifecycle listeners');
  let visibility = documentVisibility(page);
  const report = (event: LifecycleEvent, next: Visibility) => {
    visibility = next;
    listeners.emit(event);
  };
  const visibilityChange = () => {
    const next = documentVisibility(page);
    if (next !== visibility) report(next, next);
  };
  const pageHide = () => report('pagehide', 'hidden');
  const pageShow = (event: PageTransitionEvent) => {
    if (event.persisted) report('restored', 'visible');
  };
  const blur = () => report('blur', visibility);
  const focus = () => report('focus', visibility);
  page.document.addEventListener('visibilitychange', visibilityChange);
  page.addEventListener('pagehide', pageHide);
  page.addEventListener('pageshow', pageShow);
  page.addEventListener('blur', blur);
  page.addEventListener('focus', focus);
  scope.onDispose(() => {
    page.document.removeEventListener('visibilitychange', visibilityChange);
    page.removeEventListener('pagehide', pageHide);
    page.removeEventListener('pageshow', pageShow);
    page.removeEventListener('blur', blur);
    page.removeEventListener('focus', focus);
  });
  return {
    get visibility() {
      return visibility;
    },
    on: (fn) => listeners.add(fn),
  };
}
