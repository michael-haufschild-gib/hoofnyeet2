import { Container, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { RealmId } from '../../sim/content/realms';
import type { CommonArt, FuryArt } from '../art';
import { TRACKSIDE, type PropArt } from './supporters';

const GRAVITY = 2400;
/** Where props stand, as distances from the pony on either side. */
const SPOTS = [265, 410, 560, 720, 890];

// Before the opening bell a little bit of the previous audience peeks out.
const STOWAWAY: Record<RealmId, CommonArt> = {
  farm: 'carnage/sausage',
  candy: 'sprites/teeth',
  carnival: 'carnage/heart',
  office: 'carnage/brain',
  moon: 'carnage/heart',
  afterlife: 'sprites/teeth',
  reef: 'carnage/brain',
  feast: 'carnage/sausage',
  jurassic: 'carnage/heart',
  opera: 'sprites/teeth',
  gut: 'carnage/sausage',
  clock: 'carnage/brain',
  hearse: 'carnage/heart',
  chapel: 'sprites/teeth',
  pier: 'carnage/brain',
  morgue: 'sprites/teeth',
  nebula: 'carnage/heart',
  flume: 'carnage/brain',
  cistern: 'carnage/sausage',
  diner: 'carnage/sausage',
  ashes: 'carnage/heart',
  aviary: 'sprites/teeth',
  crypt: 'carnage/brain',
  noon: 'carnage/heart',
};

interface Prop {
  sprite: Sprite;
  x: number;
  tall: number;
  size: number;
  radius: number;
  mode: 'standing' | 'flying' | 'gone';
  rocked: number;
  side: number;
  vx: number;
  vy: number;
  spin: number;
}

/** Clutter along the back of the track. It exists to be smashed. */
export class Props {
  readonly view = new Container<Sprite>();
  private readonly props: Prop[] = [];
  private readonly art: FuryArt;
  private readonly roll: () => number;
  private readonly guest = new Sprite();
  private arrived = 0;
  private time = 0;

  constructor(art: FuryArt, roll: () => number) {
    this.art = art;
    this.roll = roll;
    this.guest.anchor.set(0.5);
    this.guest.visible = false;
    this.view.addChild(this.guest);
  }

  private texture(art: PropArt) {
    return 'file' in art ? this.art.get(art.file) : this.art.actor(art.actor);
  }

  /** Clears the old clutter and sets out a world's own. */
  setRealm(id: RealmId) {
    for (const sprite of this.view.children) {
      sprite.visible = false;
      sprite.texture = Texture.EMPTY;
    }
    this.arrived = this.time;
    this.guest.texture = this.art.common(STOWAWAY[id]);
    this.props.length = 0;
    const kinds = TRACKSIDE[id].props;
    SPOTS.forEach((spot, index) => {
      for (const side of [-1, 1]) {
        const art = kinds[(index * 2 + (side + 1) / 2) % kinds.length];
        if (!art) continue;
        const sprite =
          this.view.children[this.props.length + 1] ??
          this.view.addChild(new Sprite());
        sprite.texture = this.texture(art);
        sprite.anchor.set(0.5, 1);
        const x = side * (spot + this.roll() * 60);
        const tall = 64 + this.roll() * 34;
        const size = tall / Math.max(1, sprite.texture.height);
        const radius = (tall + size * sprite.texture.width) * 0.5;
        sprite.scale.set(size);
        sprite.position.set(x, -4);
        sprite.rotation = 0;
        sprite.renderable = true;
        sprite.visible = true;
        this.props.push({
          sprite,
          x,
          tall,
          size,
          radius,
          mode: 'standing',
          rocked: this.arrived + 0.2 + Math.abs(x) / 800,
          side,
          vx: 0,
          vy: 0,
          spin: 0,
        });
      }
    });
  }

  private peek() {
    const age = this.time - this.arrived;
    const prop = this.props[0];
    const guest = this.guest;
    guest.visible = age > 0.14 && age < 0.98 && prop?.mode === 'standing';
    if (!prop || !guest.visible) return;
    const cover = prop.sprite;
    const slide =
      ease.outBack((age - 0.14) / 0.38) * ease.smoothstep((0.98 - age) / 0.2);
    const wiggle = Math.sin(age * 24);
    const size = Math.min(68 / guest.texture.width, 39 / guest.texture.height);
    const reach = cover.width * 0.48 + guest.texture.width * size * 0.17;
    guest.position.set(
      cover.x + reach * slide,
      cover.y - prop.tall * 0.46 + 4 * wiggle,
    );
    guest.rotation = -0.18 + wiggle * 0.17;
    guest.scale.set(size * (0.65 + 0.35 * slide), size * (1 - wiggle * 0.12));
  }

  private launch(prop: Prop, dir: number) {
    prop.mode = 'flying';
    prop.rocked = this.time;
    prop.vx = (dir || Math.sign(prop.x)) * (300 + this.roll() * 700);
    prop.vy = -(700 + this.roll() * 700);
    prop.spin = (this.roll() - 0.5) * 30;
    // Swap the pivot from the base to the centre of mass without a jump.
    const { sprite } = prop;
    sprite.anchor.y = 0.5;
    sprite.x += Math.sin(sprite.rotation) * prop.tall * 0.5;
    sprite.y -= Math.cos(sprite.rotation) * prop.tall * 0.5;
  }

  /**
   * Sends every standing prop within `radius` of a world position flying.
   * Returns where they stood, so the caller can add splinters and noise.
   */
  smash(x: number, radius: number, dir: number) {
    const hit: number[] = [];
    for (const prop of this.props) {
      if (prop.mode !== 'standing') continue;
      const delta = prop.sprite.x - x;
      const gap = Math.abs(delta) - radius;
      if (gap <= 0) {
        hit.push(prop.sprite.x);
        this.launch(prop, dir);
      } else if (gap < 210) {
        prop.rocked = this.time + gap / 1800;
        prop.side = Math.sign(delta);
      }
    }
    return hit;
  }

  private fall(prop: Prop, dt: number, edge: number) {
    const { sprite } = prop;
    prop.vy += GRAVITY * dt;
    sprite.x += prop.vx * dt;
    sprite.y += prop.vy * dt;
    sprite.rotation += prop.spin * dt;
    sprite.renderable = Math.abs(sprite.x) < edge + prop.radius * 1.2;
    if (sprite.y >= 700) {
      sprite.visible = false;
      prop.mode = 'gone';
      return;
    }
    const age = this.time - prop.rocked;
    const squash = Math.max(0, 1 - age * 6) * Math.cos(age * 34) * 0.22;
    sprite.scale.set(prop.size * (1 + squash), prop.size * (1 - squash));
  }

  private rock(prop: Prop, scroll: number, edge: number) {
    const { sprite } = prop;
    // Even props beyond the canvas can be smashed by a super.
    sprite.x = prop.x - scroll;
    sprite.renderable = Math.abs(sprite.x) < edge + prop.radius;
    if (!sprite.renderable) return;
    const age = Math.max(0, this.time - prop.rocked);
    const damp = Math.max(0, 1 - age * 1.35);
    const tilt = prop.side * Math.sin(age * 21) * damp * damp * 0.28;
    sprite.rotation = tilt;
    sprite.y = -4 - Math.abs(tilt) * Math.min(sprite.width, prop.tall) * 0.39;
  }

  /** The impact tips nearby props and throws the ones that got hit. */
  update(time: number, dt: number, scroll: number, edge: number) {
    this.time = time;
    for (const prop of this.props) {
      if (prop.mode === 'standing') this.rock(prop, scroll, edge);
      else if (prop.mode === 'flying') this.fall(prop, dt, edge);
    }
    this.peek();
  }
}
