import { Container, Sprite } from 'pixi.js';
import type { RealmId } from '../../sim/content/realms';
import type { FuryArt } from '../art';
import { TRACKSIDE, type PropArt } from './supporters';

const GRAVITY = 2400;
/** Where props stand, as distances from the pony on either side. */
const SPOTS = [265, 410, 560, 720, 890];

interface Prop {
  sprite: Sprite;
  x: number;
  tall: number;
  standing: boolean;
  vx: number;
  vy: number;
  spin: number;
}

/** Clutter along the back of the track. It exists to be smashed. */
export class Props {
  readonly view = new Container();
  private readonly props: Prop[] = [];
  private readonly art: FuryArt;
  private readonly roll: () => number;

  constructor(art: FuryArt, roll: () => number) {
    this.art = art;
    this.roll = roll;
  }

  private texture(art: PropArt) {
    return 'file' in art ? this.art.get(art.file) : this.art.actor(art.actor);
  }

  /** Clears the old clutter and sets out a world's own. */
  setRealm(id: RealmId) {
    for (const prop of this.props.splice(0)) prop.sprite.destroy();
    const kinds = TRACKSIDE[id].props;
    SPOTS.forEach((spot, index) => {
      for (const side of [-1, 1]) {
        const art = kinds[(index * 2 + (side + 1) / 2) % kinds.length];
        if (!art) continue;
        const sprite = new Sprite(this.texture(art));
        sprite.anchor.set(0.5, 1);
        const x = side * (spot + this.roll() * 60);
        const tall = 64 + this.roll() * 34;
        this.props.push({
          sprite,
          x,
          tall,
          standing: true,
          vx: 0,
          vy: 0,
          spin: 0,
        });
        this.view.addChild(sprite);
      }
    });
  }

  /**
   * Sends every standing prop within `radius` of a world position flying.
   * Returns where they stood, so the caller can add splinters and noise.
   */
  smash(x: number, radius: number, dir: number) {
    const hit: number[] = [];
    for (const prop of this.props) {
      if (!prop.standing || Math.abs(prop.sprite.x - x) > radius) continue;
      prop.standing = false;
      prop.vx = (dir || Math.sign(prop.x)) * (300 + this.roll() * 700);
      prop.vy = -(700 + this.roll() * 700);
      prop.spin = (this.roll() - 0.5) * 30;
      hit.push(prop.sprite.x);
    }
    return hit;
  }

  private fall(prop: Prop, dt: number) {
    prop.vy += GRAVITY * dt;
    prop.sprite.x += prop.vx * dt;
    prop.sprite.y += prop.vy * dt;
    prop.sprite.rotation += prop.spin * dt;
    prop.sprite.visible = prop.sprite.y < 700;
  }

  /** Sways the standing props and drops the smashed ones. */
  update(time: number, dt: number, scroll: number) {
    for (const prop of this.props) {
      const sprite = prop.sprite;
      if (!prop.standing) {
        this.fall(prop, dt);
        continue;
      }
      const texture = sprite.texture;
      const wide = (prop.tall * texture.width) / Math.max(1, texture.height);
      sprite.setSize(wide, prop.tall);
      sprite.position.set(prop.x - scroll, -4);
      sprite.rotation = Math.sin(time * 1.8 + prop.x) * 0.03;
    }
  }
}
