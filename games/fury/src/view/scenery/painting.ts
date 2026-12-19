import { Container, Sprite, type Texture } from 'pixi.js';
import type { Tier } from '../../../../../packages/core/src/index';
import type { RealmId } from '../../sim/content/realms';
import type { Venue } from '../../sim/content/venues';
import { CIRCUIT } from '../../sim/content/worlds';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import {
  CAROUSEL_PARTS,
  DUCK_FLOAT,
  MINISTRY_PARTS_PATH,
  stageParts,
  TOWER_PARTS,
} from '../players/program';
import { CarnivalRide } from './carousel';
import { composePicture } from './composition';
import { DinnerMotion } from './dinner/dinner';
import { MidwayMotion } from './midway/midway';
import { isMidwayLevel } from './midway/pages';
import { ReturnVenue, rollReturnVenue } from './venues/venues';
import { MinistryOffice } from './office/ministry';
import { FarmWinds } from './sky';
import { ClockTower } from './tower';
import { Vents } from './vents/vents';
import { Waterworks } from './water';
import { Windmill } from './windmill';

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
    return new MidwayMotion(level, picture, parts);
  if (level > CIRCUIT) return new ReturnVenue(level, picture, parts);
  if ((id === 'moon' || id === 'feast') && parts)
    return new DinnerMotion(id, picture, parts);
  return home(id, art, picture);
}

function home(scene: RealmId, art: FuryArt, picture: Texture) {
  switch (scene) {
    case 'farm':
      return new Windmill(art);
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
      return new Waterworks(scene, picture);
    case 'afterlife':
      return new Waterworks(scene, picture, art.get(DUCK_FLOAT));
    default:
      return null;
  }
}

class Landscape {
  readonly image: Sprite;
  readonly front = new Container();
  private readonly details: ReturnType<typeof dress>;
  private cutoff = 1;

  constructor(picture: Texture, art: FuryArt, scene: Venue) {
    this.image = new Sprite(picture);
    this.image.anchor.set(0.5, 1);
    this.details = dress(scene, art, picture);
    if (this.details) this.front.addChild(this.details.view);
  }

  fit(scale: number, top: number, visible: number, lane: number) {
    const { width, height } = this.image.texture;
    const unit = Math.abs(scale);
    this.image.scale.set(scale, unit);
    this.image.y = top + height * unit;
    this.front.scale.copyFrom(this.image.scale);
    this.front.y = top;
    this.cutoff = (lane - top) / (height * unit);
    if (this.details instanceof Windmill)
      this.details.fit(width, height, visible, lane / unit);
    if (this.details instanceof ReturnVenue)
      this.details.headland?.fit(this.front, visible);
    if (this.details instanceof DinnerMotion)
      this.details.fitSky(top / (height * unit));
  }

  get responsive() {
    const rig = this.details;
    return rig && 'wreck' in rig ? rig : null;
  }

  /** Moving the whole assembly keeps the parts registered to the paint throughout a trip. @hot */
  place(x: number, seen: boolean, time: number, tier: Tier, fade: number) {
    this.image.visible = seen;
    this.front.visible = seen;
    if (!seen) return;
    this.image.x = x;
    if (!this.details) return;
    this.front.x = x - (this.image.texture.width * this.image.scale.x) / 2;
    this.details.frame(time, tier, this.cutoff, fade);
  }
}

/** A continuous strip of scenery. Clouds pass between the mountains and the windmill. */
export class Painting {
  readonly view = new Container({ label: 'painting' });
  readonly wind: FarmWinds | null;
  private readonly main: Landscape;
  private readonly mirror: Landscape;
  private readonly scene: Venue;
  private readonly fade: number;
  private span = 1;
  private pan = 0;
  private centre = 0;
  private margin = 0;
  private time = 0;
  private wrecked = false;

  constructor(picture: Texture, art: FuryArt, venue: Venue, fade: number) {
    this.scene = venue;
    this.fade = fade;
    this.main = new Landscape(picture, art, this.scene);
    this.mirror = new Landscape(picture, art, this.scene);
    this.view.addChild(this.main.image, this.mirror.image);
    this.wind = venue.level === 1 ? new FarmWinds(art) : null;
    if (this.wind) this.view.addChild(this.wind.view);
    this.view.addChild(this.main.front, this.mirror.front);
  }

  /** Sink the foot of each image into the track. Refitting leaves motion on its original timeline. */
  fit(width: number, ground: number, lane: number) {
    const { span, top, pan } = composePicture(
      this.scene.id,
      width,
      ground,
      lane,
      this.scene.level,
    );
    this.span = span;
    this.pan = pan;
    const scale = span / this.main.image.texture.width;
    this.centre = width / 2;
    this.margin = (width + span) / 2 + 0.02 * width;
    this.main.fit(scale, top, width / span, lane);
    this.mirror.fit(-scale, top, width / span, lane);
    this.wind?.fit(width, span, top, lane);
  }

  /** A leg that connects at both ends of the screen still moves the set only once. */
  kick(side: Side) {
    this.main.responsive?.kick(this.time, side);
    this.mirror.responsive?.kick(this.time, side);
  }

  /** An empty move leaves the backdrop intact. A cover that saved the pony counts. */
  react(s: FuryState) {
    if (this.wrecked || !this.main.responsive) return;
    if (!stageDamage(s)) return;
    this.wrecked = true;
    this.main.responsive.wreck(this.time);
    this.mirror.responsive?.wreck(this.time);
  }

  /** A whole period is two paintings so the joins match at both seams. @hot */
  place(shift: number, time: number, tier: Tier) {
    const period = this.span * 2;
    this.time = time;
    const offset = rollReturnVenue(shift, this.pan, this.span, this.margin);
    const x = offset - Math.round(offset / period) * period;
    const other = x + (x > 0 ? -this.span : this.span);
    this.main.place(
      this.centre + x,
      Math.abs(x) <= this.margin,
      time,
      tier,
      this.fade,
    );
    this.mirror.place(
      this.centre + other,
      Math.abs(other) < this.margin,
      time,
      tier,
      this.fade,
    );
    this.wind?.frame(time, shift);
  }
}

function stageDamage(s: FuryState) {
  const then = s.checkpoint.tally;
  if (s.tally.lastSpecial?.atHit !== then.lastSpecial?.atHit) return true;
  if (s.tally.bosses > then.bosses) return true;
  if (s.phase !== 'boss') return false;
  for (const foe of s.enemies)
    if (foe.kind === 'boss' && foe.hp < foe.maxHp) return true;
  return false;
}
