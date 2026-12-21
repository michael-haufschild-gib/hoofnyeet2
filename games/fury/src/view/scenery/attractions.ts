import type { Texture } from 'pixi.js';
import type { RealmId } from '../../sim/content/realms';
import type { Venue } from '../../sim/content/venues';
import { CIRCUIT } from '../../sim/content/worlds';
import type { FuryArt } from '../art';
import { ClimateWorks } from './climate/factory';
import { SunkenFlume } from '../flume/depth';
import {
  CAROUSEL_PARTS,
  DUCK_FLOAT,
  MINISTRY_PARTS_PATH,
  stageParts,
  TOWER_PARTS,
} from '../players/program';
import { CarnivalRide } from './carousel';
import { DinnerMotion } from './dinner/dinner';
import { MidwayMotion } from './midway/midway';
import { isMidwayLevel } from './midway/pages';
import { ReturnVenue } from './venues/venues';
import { MinistryOffice } from './office/ministry';
import { Showground } from './showground/showground';
import { ClockTower } from './tower';
import { Vents } from './vents/vents';
import { Waterworks, waterReady } from './water';

function props(level: number, art: FuryArt) {
  if (level === 13) return art.actor('ghost');
  if (level === 25) return art.actor('bareEgg');
  if (level === 28) return art.actor('eggParcel');
  const path = stageParts(level);
  return path ? art.get(path) : undefined;
}

function dress({ level, id }: Venue, art: FuryArt, picture: Texture) {
  const parts = props(level, art);
  if (isMidwayLevel(level) && parts)
    return new MidwayMotion(level, picture, parts, art);
  if (level > CIRCUIT) return new ReturnVenue(level, picture, parts);
  if ((id === 'moon' || id === 'feast') && parts)
    return new DinnerMotion(id, picture, parts, art);
  return home(id, art, picture);
}

function home(scene: RealmId, art: FuryArt, picture: Texture) {
  switch (scene) {
    case 'clock':
      return new ClockTower(picture, art.get(TOWER_PARTS));
    case 'candy':
    case 'jurassic':
    case 'opera':
      return new Vents(scene, picture);
    case 'carnival':
      return new CarnivalRide(picture, art.get(CAROUSEL_PARTS));
    case 'office':
      return new MinistryOffice(picture, art.get(MINISTRY_PARTS_PATH));
    case 'reef':
    case 'gut':
    case 'afterlife':
      return new Waterworks(
        scene,
        picture,
        scene === 'afterlife' ? art.get(DUCK_FLOAT) : undefined,
        art,
      );
    default:
      return null;
  }
}

function showground(venue: Venue, art: FuryArt) {
  const { id } = venue;
  return venue.level <= CIRCUIT &&
    (id === 'candy' ||
      id === 'carnival' ||
      id === 'office' ||
      id === 'jurassic' ||
      id === 'opera' ||
      id === 'clock')
    ? new Showground(id, art)
    : null;
}

/** Later worlds arrive with their scenery and keep the same actors on every rematch. */
export const ATTRACTIONS = {
  dress,
  waterReady,
  showground,
  ClimateWorks,
  SunkenFlume,
};
