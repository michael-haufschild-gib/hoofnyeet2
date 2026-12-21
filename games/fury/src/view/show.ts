import { gibletsAt } from '../content/ringside';
import type { FuryState } from '../sim/types/types';
import type { FuryMusic } from '../audio/music';
import type { FuryCues } from '../audio/player';
import type { Arena } from './arena/arena';
import type { FrontRow } from './arena/stands/front-row';
import type { FuryArt } from './art';
import type { Banner } from './banner';
import type { Acts } from './gear/acts';
import type { Gizmos } from './gear/gizmos';
import type { Loadout } from './gear/loadout';
import type { StolenBench } from './tribunal/stolen';
import type { MeatPress } from './headliners/press';
import type { CastView } from './cast';
import type { Halftime } from './halftime/halftime';
import type { Gore } from './gore';
import type { Hud } from './hud';
import type { Pads } from './pads';
import type { PonyView } from './pony-view';
import type { Popups } from './popups';
import { CombatInk } from './fx/combat-ink';
import { DISTANT_BACKDROP } from './shaders/backdrop';
import { Lens } from './shaders/lens';
import { Rupture } from './shaders/rupture';
import { toUnit } from './controls/layout';
import type { FuryStage, StageHost } from './stage';
import type { Stunts } from './stunts';
import type { SuperShow } from './supers/super-show';
import type { TapeView } from './tape';

export { toScreen, toUnit } from './controls/layout';

/** Link the level's screen effects after construction and before the first blow. */
export function prepareEffects(stage: FuryStage, host: StageHost) {
  const scope = host.scope('level');
  const depth = host.passes.use(DISTANT_BACKDROP, scope);
  void depth.prepare?.(host.renderer);
  stage.focusBackground(depth.filter);
  // The sheet is invisible until the first knockout, too late to link it then.
  stage.paper.prepare(host.renderer);
  const lens = scope.own(new Lens());
  const ink = scope.own(new CombatInk());
  lens.prepare(host.renderer);
  ink.prepare(host.renderer);
  stage.fight.addChild(ink.view);
  const rupture = scope.own(new Rupture(host));
  stage.scene.filters = [rupture.filter];
  return { lens, ink, rupture };
}

/** Everything the director can reach to turn an event into a spectacle. */
export interface Show {
  stage: FuryStage;
  arena: Arena;
  front: FrontRow;
  halftime: Halftime;
  art: FuryArt;
  cast: CastView;
  press: MeatPress;
  stolen?: StolenBench;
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

/** What comes out of an organ when it meets the track. */
const RAIN_BLOOD = 0xc81e2e;

/** Tie arena collisions to the same seeded stream as lens splatter. */
export function wireSpatter({
  stage,
  roll,
  lens,
  gore,
  cues,
  arena,
}: Pick<Show, 'stage' | 'roll' | 'lens' | 'gore' | 'cues' | 'arena'>) {
  gore.onSmack = (x, y, blood) => {
    const at = toUnit(stage.layout, x, y);
    const fit = Math.min(1, (stage.layout.width / stage.layout.height) * 1.3);
    const out = (at.x < 0.5 ? -1 : 1) * (0.16 + roll() * 0.2);
    // A body arriving near the rim still needs room for the outward spray.
    const launch = Math.max(0.38, Math.min(0.62, at.x));
    const sx = Math.max(0.06, Math.min(0.94, launch + out));
    const size = (0.075 + roll() * 0.05) * fit;
    const lane = stage.layout.lane / stage.layout.height;
    const room = Math.max(0.04, lane - size * 1.2 - 0.1);
    lens.splat(sx, 0.1 + roll() * room, size, blood);
    cues.play('smack', roll());
    stage.shake(0.25);
  };
  arena.onSplat = (x) => {
    gore.stain(x, 6 + roll() * 20, RAIN_BLOOD, 0.45);
    gore.spray(x, -6, RAIN_BLOOD, 3, 0, 0.32);
  };
}

/** Keep the verdict honest, then let the warning fade on the way out. */
export function dangerOf(s: FuryState) {
  if (s.phase === 'travel') return 0;
  const { hearts, maxHearts } = s.pony;
  return Math.min(1, (maxHearts - hearts) / Math.max(1, maxHearts - 1));
}

/** Retire every prop before the old venue releases its sheets and the next cast joins. */
export function resetLineup(show: Show, s: FuryState, instant: boolean) {
  const { route, stop } = s;
  const rain = gibletsAt(stop);
  show.front.arrive(s);
  show.arena.plague.active = s.muts.includes('plague');
  show.arena.rain.active = rain;
  show.arena.doom.stop = stop;
  show.gore.wipe(instant ? 'reset' : 'travel');
  show.lens.clear();
  show.ink.clearInjury();
  show.press.clear();
  show.stolen?.destroy();
  delete show.stolen;
  show.cast.clear();
  show.halftime.clear();
  show.supers.clear();
  show.stunts.clear();
  show.gizmos.clear();
  show.extras.clear();
  show.machinery.clear();
  if (!instant) show.art.keepTrip(route, stop, 'crossfade');
  show.arena.doom.down = false;
  show.gore.gravity = s.muts.includes('moon') ? 0.32 : 1;
  show.pony.vanish(false);
  show.pony.cool = rain;
}
