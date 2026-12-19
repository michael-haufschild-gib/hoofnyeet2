/**
 * What the device is (CapsPort, read once), its class for budgets and
 * tiers, and its vibration (HapticsPort).
 */

import type { CapsPort, DeviceClass, HapticsPort } from '@kiln/core';

/** What the caps read from the page. */
export interface CapsPage {
  matchMedia(query: string): Pick<MediaQueryList, 'matches'>;
  readonly navigator: Pick<Navigator, 'maxTouchPoints'>;
}

/** The primary pointer by the (pointer: …) media queries. */
function pointerOf(page: CapsPage): CapsPort['pointer'] {
  for (const kind of ['coarse', 'fine', 'none'] as const)
    if (page.matchMedia(`(pointer: ${kind})`).matches) return kind;
  return 'unknown';
}

/**
 * navigator.platform, which the DOM types mark deprecated: it is still the
 * one signal iPadOS gives, reporting 'MacIntel' with touch points.
 */
function platformOf(navigator: object): string {
  const platform: unknown = Reflect.get(navigator, 'platform');
  return typeof platform === 'string' ? platform : '';
}

/** The device's caps, read now. */
export function webCaps(page: CapsPage): CapsPort {
  const { navigator } = page;
  return Object.freeze({
    pointer: pointerOf(page),
    touchPoints: navigator.maxTouchPoints || 0,
    platform: platformOf(navigator),
    vibration:
      typeof Reflect.get(navigator, 'vibrate') === 'function'
        ? 'supported'
        : 'none',
    motion: page.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'reduced'
      : 'full',
  });
}

/**
 * 'mobile' for a coarse primary pointer, an iPad (iPadOS claims to be a Mac,
 * 'MacIntel', but has more than one touch point) or a pointer no media query
 * describes; 'desktop' otherwise.
 */
export function classifyDevice(caps: CapsPort): DeviceClass {
  if (caps.pointer === 'coarse' || caps.pointer === 'unknown') return 'mobile';
  return caps.platform === 'MacIntel' && caps.touchPoints > 1
    ? 'mobile'
    : 'desktop';
}

/** A page asking to conserve data should skip speculative downloads. */
export function prefersReducedData(page: CapsPage = window): boolean {
  if (page.matchMedia('(prefers-reduced-data: reduce)').matches) return true;
  const connection: unknown = Reflect.get(page.navigator, 'connection');
  return (
    typeof connection === 'object' &&
    connection !== null &&
    Reflect.get(connection, 'saveData') === true
  );
}

/** The longest pulse, in ms, a pattern may ask for. */
export const LONGEST_PULSE_MS = 5000;

/** One pulse length made whole and kept within 0..LONGEST_PULSE_MS: a stray -1 would vibrate for hours. */
function pulseMs(ms: number): number {
  return Number.isFinite(ms)
    ? Math.min(Math.max(Math.round(ms), 0), LONGEST_PULSE_MS)
    : 0;
}

/** `pattern` as navigator.vibrate takes it, each length kept safe by pulseMs. */
export function vibrationOf(
  pattern: number | readonly number[],
): number | number[] {
  return typeof pattern === 'number' ? pulseMs(pattern) : pattern.map(pulseMs);
}

/** What the haptics read from the page. */
export type HapticsPage = {
  readonly navigator: Partial<Pick<Navigator, 'vibrate' | 'userActivation'>>;
};

/**
 * Vibration through navigator.vibrate, once the page is activated: by the
 * browser's own record where it keeps one (navigator.userActivation), else
 * by `gestured`, which reads whether a gesture reached the page.
 */
export function webHaptics(
  page: HapticsPage,
  gestured: () => boolean,
): HapticsPort {
  return {
    pulse(pattern) {
      const { navigator } = page;
      if (typeof navigator.vibrate !== 'function') return;
      const active = navigator.userActivation?.hasBeenActive ?? gestured();
      if (active) navigator.vibrate(vibrationOf(pattern));
    },
  };
}
