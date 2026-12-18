import { Container, Sprite, type Texture } from 'pixi.js';
import type { Tier } from '../../../../../packages/core/src/index';
import { realmArt, type RealmId } from '../../sim/content/realms';
import type { FuryArt } from '../art';
import {
  CAROUSEL_PARTS,
  DUCK_FLOAT,
  MINISTRY_PARTS_PATH,
  TOWER_PARTS,
} from '../players/program';
import { CarnivalRide } from './carousel';
import { composePicture } from './composition';
import { MinistryOffice } from './office/ministry';
import { FarmWinds } from './sky';
import { ClockTower } from './tower';
import { Vents } from './vents/vents';
import { Waterworks } from './water';
import { Windmill } from './windmill';

function dress(scene: RealmId | null, art: FuryArt, picture: Texture) {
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

  constructor(picture: Texture, art: FuryArt, scene: RealmId | null) {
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
  private readonly scene: RealmId | null;
  private readonly fade: number;
  private span = 1;
  private pan = 0;
  private centre = 0;
  private margin = 0;

  constructor(picture: Texture, art: FuryArt, realm: RealmId, fade: number) {
    this.scene = picture === art.get(realmArt(realm)) ? realm : null;
    this.fade = fade;
    this.main = new Landscape(picture, art, this.scene);
    this.mirror = new Landscape(picture, art, this.scene);
    this.view.addChild(this.main.image, this.mirror.image);
    this.wind = this.scene === 'farm' ? new FarmWinds(art) : null;
    if (this.wind) this.view.addChild(this.wind.view);
    this.view.addChild(this.main.front, this.mirror.front);
  }

  /** Sink the foot of each image into the track. Refitting leaves motion on its original timeline. */
  fit(width: number, ground: number, lane: number) {
    const { span, top, pan } = composePicture(this.scene, width, ground, lane);
    this.span = span;
    this.pan = pan;
    const scale = span / this.main.image.texture.width;
    this.centre = width / 2;
    this.margin = (width + span) / 2 + 0.02 * width;
    this.main.fit(scale, top, width / span, lane);
    this.mirror.fit(-scale, top, width / span, lane);
    this.wind?.fit(width, span, top, lane);
  }

  /** A whole period is two paintings so the joins match at both seams. @hot */
  place(shift: number, time: number, tier: Tier) {
    const period = this.span * 2;
    const offset = shift + this.pan;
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
