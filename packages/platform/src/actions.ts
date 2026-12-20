/**
 * Action maps: which keys, pause keys, mouse and gamepad buttons and zones
 * press which of a game's actions.
 */

import type { Json, ViewportInfo } from '@kiln/core';
import type { ActionChords } from './chords.ts';

/** A rect in the container's CSS px: [x, y, width, height] from its top left corner. */
export type ZoneRect = readonly [
  x: number,
  y: number,
  width: number,
  height: number,
];

/** A region for fingers, pens and eligible primary mouse clicks. */
export interface ActionZone<A> {
  readonly action: A;
  /** True for a drawn control ahead of mouse[0], false for touch and pen only. */
  readonly mousePrimary?: boolean;
  /** Where the zone is for a viewport; the view draws the pad from the same rect. */
  rect(viewport: ViewportInfo): ZoneRect;
}

/** How the player's input maps to actions `A`. */
export interface ActionMap<A> {
  /** Checked at each physical down, before chord pairing. A locked hold requires a fresh press. */
  enabled?(this: void, action: A): boolean;
  /** Optional two-contact gestures. Ordinary actions still fire at their own timestamp. */
  readonly chords?: ActionChords<A>;
  /**
   * Actions by KeyboardEvent.code ('KeyF', 'ArrowLeft', 'Space'): where the
   * key sits, whatever letter the layout prints on it.
   */
  readonly keys?: Readonly<Record<string, A>>;
  /** Codes that pause, such as 'Escape' and 'KeyP'. */
  readonly pause?: readonly string[];
  /**
   * Actions by MouseEvent.button (0 primary, 1 middle, 2 secondary, 3 back,
   * 4 forward, up to 15 for extra buttons), plus wheel for a vertical turn.
   * An absent primary binding lets clicks through to all eligible zones.
   */
  readonly mouse?: Readonly<Record<number, A> & { wheel?: A }>;
  /** Actions by button index of the standard gamepad layout (0 is the bottom face button). */
  readonly pad?: Readonly<Record<number, A>>;
  /** Where zones overlap, the first eligible zone takes the press. */
  readonly zones?: readonly ActionZone<A>[];
}

/** An action map checked and laid out for lookups. */
export interface BoundMap {
  readonly enabled?: ActionMap<Json>['enabled'];
  readonly keys: ReadonlyMap<string, Json>;
  readonly pause: ReadonlySet<string>;
  readonly mouse: NonNullable<ActionMap<Json>['mouse']>;
  /** Zones eligible for a primary click, in hit-test order. */
  readonly primaryZones: readonly ActionZone<Json>[];
  /** [button index, action] pairs. */
  readonly pad: readonly (readonly [number, Json])[];
  readonly zones: readonly ActionZone<Json>[];
}

/** Cmd's codes (OS in older Firefox): while Cmd is down, macOS sends no keyup for the other keys. */
export const COMMAND_KEYS: ReadonlySet<string> = new Set([
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
]);

/** Keys whose presses are chords the browser and the OS own, so they never press. */
const MODIFIERS = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  ...COMMAND_KEYS,
]);

/** What makes `map` unusable, one clause each. */
function mapProblems(map: ActionMap<Json>): string[] {
  const keys = Object.keys(map.keys ?? {});
  const pause = map.pause ?? [];
  return [
    ...[...keys, ...pause]
      .filter((code) => MODIFIERS.has(code))
      .map(
        (code) => `maps ${code}, a modifier whose chords pass to the browser`,
      ),
    ...pause
      .filter((code) => keys.includes(code))
      .map((code) => `maps ${code} both to an action and to pause`),
    ...Object.keys(map.mouse ?? {})
      .filter((button) => !/^(wheel|[0-9]|1[0-5])$/.test(button))
      .map((button) => `maps mouse button ${button}, outside 0 through 15`),
    ...Object.keys(map.pad ?? {})
      .filter((button) => !/^(0|[1-9][0-9]{0,2})$/.test(button))
      .map((button) => `maps gamepad button ${button}, not an index from 0`),
  ];
}

/**
 * `map` laid out for lookups. Throws an [AGENT FIX] RangeError when a key is
 * a modifier, a code both presses an action and pauses, or a mouse or
 * gamepad button index is invalid.
 */
export function bindMap(map: ActionMap<Json>): BoundMap {
  const problems = mapProblems(map);
  if (problems.length > 0)
    throw new RangeError(
      `[AGENT FIX]: the action map ${problems.join('; ')}. Map each code once, to an action or to pause, and press actions with plain keys.`,
    );
  const mouse = { ...map.mouse };
  const zones = [...(map.zones ?? [])];
  return {
    enabled: map.enabled,
    keys: new Map(Object.entries(map.keys ?? {})),
    pause: new Set(map.pause),
    mouse,
    primaryZones:
      mouse[0] === undefined
        ? zones.filter((zone) => zone.mousePrimary !== false)
        : zones.filter((zone) => zone.mousePrimary),
    pad: Object.entries(map.pad ?? {}).map(
      ([button, action]) => [Number(button), action] as const,
    ),
    zones,
  };
}

/** True when the point (x, y) lies in `rect`, its right and bottom edges excluded. */
function contains(rect: ZoneRect, x: number, y: number): boolean {
  const [left, top, width, height] = rect;
  return x >= left && x < left + width && y >= top && y < top + height;
}

/** The first zone holding the point (x, y), in the container's CSS px, or null. */
export function zoneAt(
  zones: readonly ActionZone<Json>[],
  viewport: ViewportInfo,
  x: number,
  y: number,
): ActionZone<Json> | null {
  return zones.find((zone) => contains(zone.rect(viewport), x, y)) ?? null;
}
