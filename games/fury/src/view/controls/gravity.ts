import type { Container } from 'pixi.js';
import type { CapsPort } from '../../../../../packages/core/src/index';
import { KNOCKOUT_CUES } from '../../content/finish';
import { overtime, sunStop } from '../../sim/content/realms';
import { venueAt } from '../../sim/content/venues';
import type { FuryState } from '../../sim/types/types';
import type { Layout } from './layout';
import { fitSky } from './scoreboard';

/** The ordinary stage scale, also restored on the return to the floor. */
export function fightZoom(width: number, portrait: boolean, play: number) {
  return Math.min(width / (portrait ? 580 : 760), play / 470);
}

// Never turn a performer edge-on while a live hit is being sampled. One
// cut reverses the force, then the belt accelerates into its upper stop.
function lift(age: number) {
  if (age >= 0.54) return 0;
  if (age < 0.34) {
    const t = age / 0.34;
    return 1 - t * t;
  }
  const bounce = (age - 0.34) / 0.2;
  return 0.34 * bounce * (1 - bounce);
}

function upperStop({ play, ground, board, zoom }: Layout) {
  return Math.min(320 * zoom, Math.max(play - ground, board.bottom + 9 * zoom));
}

function hangBill(layout: Layout, reversed: boolean) {
  const { board, ui, ground, lane, cx, pads, play } = layout;
  const natural = fightZoom(layout.width, layout.portrait, play);
  const edge = Math.min(play, pads.L.y);
  // Reserve the real projectile apex and its lip. A short notched phone
  // frames the entire fight a little wider once, before either gun enters.
  const label = board.split ? 0 : 24 * ui + 10 * natural;
  const room = edge - upperStop(layout) - label;
  const clearance = Math.max(natural * 0.6, board.bottom / 310, room / 276);
  const zoom = reversed ? Math.min(natural, clearance) : natural;
  layout.zoom = zoom;
  layout.span = cx / zoom;
  const sky = fitSky(board, ui, ground, zoom, lane, cx);
  layout.sky = sky;
  if (!reversed) return;
  // Phones use the empty sky below the two upturned guns. The short
  // screen's original gap between the two score plates is already clear.
  const height = sky.bout.bottom - sky.bout.top;
  const bottom = board.split
    ? Math.min(sky.bout.bottom, upperStop(layout) - 9 * zoom)
    : Math.min(play, pads.L.y) - 10 * zoom;
  const top = board.split
    ? Math.max(board.numbersY + 17 * ui, bottom - height)
    : bottom -
      Math.min(
        height,
        Math.max(24 * ui, bottom - upperStop(layout) - 276 * zoom),
      );
  sky.ring.top = sky.bout.top = top;
  sky.ring.bottom = sky.bout.bottom = bottom;
  sky.orbitBout.top = sky.orbitLive.top = top;
  sky.orbitBout.bottom = sky.orbitLive.bottom =
    top + Math.min(24 * ui, 32 * zoom);
  sky.opening = sky.bout;
}

/** The first Yolk Belt bill belongs to Ray. Save final clocks and the overtime double acts. */
export class BeltGravity {
  private age: number | undefined;
  private readonly motion: CapsPort['motion'];

  constructor(motion: CapsPort['motion']) {
    this.motion = motion;
  }

  private follow(s: FuryState) {
    if (s.phase === 'dead') return;
    // The paper covers every corner after the losing rig comes apart.
    if (s.phase === 'clear' && s.time - s.since < KNOCKOUT_CUES.breakup + 0.08)
      return;
    this.age = undefined;
    if (
      s.phase !== 'boss' ||
      overtime(s.route, s.stop) ||
      sunStop(s.route, s.stop)
    )
      return;
    if (venueAt(s.route, s.stop).level === 29) this.age = s.time - s.since;
  }

  /** Keep the last pose through death, rotation and a held frame. A new intro clears it. */
  place(layout: Layout, s: FuryState) {
    this.follow(s);
    const hanging = this.age !== undefined;
    const wasHanging = layout.roof > 0;
    if (hanging !== wasHanging) hangBill(layout, hanging);
    if (this.age === undefined) {
      layout.roof = 0;
      layout.beltAge = undefined;
      return;
    }
    const { ground, play, pads, zoom } = layout;
    const top = upperStop(layout);
    layout.beltAge = this.motion === 'full' ? this.age : 2;
    const fall = lift(layout.beltAge);
    // The first loaded gun clears the thumb row even before the belt docks.
    const room = Math.min(play, pads.L.y) - top - 208 * zoom;
    const rise = Math.min(
      63 * zoom,
      (ground - top) * 0.22,
      320 * zoom - top,
      room,
    );
    layout.roof = top + Math.max(0, rise) * fall;
  }
}

/** Reflect the existing camera, preserving horizontal aim, roll, zoom and the shared layer order. */
export function turnBelt(
  layout: Layout,
  world: Container,
  painting: Container,
  air: Container,
) {
  if (layout.roof) {
    world.y = layout.ground + layout.roof - world.y;
    world.scale.y *= -1;
    world.rotation *= -1;
  } else if (painting.scale.y > 0) return;
  hangBackdrop(painting, layout);
  hangBackdrop(air, layout);
}

/** The stage and a live command use one local pixel grid even across a reversed contact. */
export function hangBackdrop(view: Container, layout: Layout) {
  view.scale.y = layout.roof ? -1 : 1;
  view.y = layout.roof ? layout.ground + layout.roof : 0;
}
