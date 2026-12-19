import type { FuryMusic } from '../audio/music';
import type { FuryCues } from '../audio/player';
import type { Arena } from './arena/arena';
import type { FrontRow } from './arena/stands/front-row';
import type { FuryArt } from './art';
import type { Banner } from './banner';
import type { Acts } from './gear/acts';
import type { Gizmos } from './gear/gizmos';
import type { Loadout } from './gear/loadout';
import type { CastView } from './cast';
import type { Halftime } from './halftime/halftime';
import type { Gore } from './gore';
import type { Hud } from './hud';
import type { Pads } from './pads';
import type { PonyView } from './pony-view';
import type { Popups } from './popups';
import type { CombatInk } from './fx/combat-ink';
import type { Lens } from './shaders/lens';
import type { Rupture } from './shaders/rupture';
import type { FuryStage, Layout } from './stage';
import type { Stunts } from './stunts';
import type { SuperShow } from './supers/super-show';
import type { TapeView } from './tape';

/** Everything the director can reach to turn an event into a spectacle. */
export interface Show {
  stage: FuryStage;
  arena: Arena;
  front: FrontRow;
  halftime: Halftime;
  art: FuryArt;
  cast: CastView;
  gore: Gore;
  popups: Popups;
  hud: Hud;
  pads: Pads;
  banner: Banner;
  pony: PonyView;
  lens: Lens;
  ink: CombatInk;
  rupture: Rupture;
  supers: SuperShow;
  stunts: Stunts;
  tape: TapeView;
  gizmos: Gizmos;
  loadout: Loadout;
  /** Odd one-off pictures: the death gags and the like. */
  extras: Acts;
  /** Machinery behind the fighters, clear of the player's targets. */
  machinery: Acts;
  cues: FuryCues;
  music: FuryMusic;
  /** Cosmetic randomness; never feeds back into the simulation. */
  roll: () => number;
  /** Kills staged so far, which paces the bodies thrown at the camera. */
  kills: number;
  /** Simulation time of the last coin chime, to keep a jackpot from clipping. */
  chimed: number;
  /** Simulation time a tin hat last rang, so a crowd of them is one clang. */
  clanged: number;
  /** The run's body count when last looked at, or less than nought at first. */
  bodies: number;
}

/** Converts a world position into 0..1 across the screen, for the shaders. */
export function toUnit(layout: Layout, x: number, y: number) {
  const at = toScreen(layout, x, y);
  return { x: at.x / layout.width, y: at.y / layout.height };
}

/** Converts a world position into screen pixels. */
export function toScreen(layout: Layout, x: number, y: number) {
  return { x: layout.cx + x * layout.zoom, y: layout.ground + y * layout.zoom };
}
