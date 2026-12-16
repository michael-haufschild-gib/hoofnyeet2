import { Container, Sprite } from 'pixi.js';
import { CostumeSheen } from '../../../game/effects/shaders/costume-sheen';
import { HATS, MAX_HATS } from '../../gear/rank';
import type { FuryArt } from '../art';

/** World units: how wide a hat is and how far each sits above the last. */
const WIDTH = 44;
const STEP = 15;
/** Seconds a new hat takes to fall onto the pile. */
const DROP = 0.55;

interface Worn {
  sprite: Sprite;
  /** Seconds since it was added; a hat is in the air until DROP. */
  age: number;
}

/** A hat picture by its place in the pile: seven, repeating, then the crown. */
export function hatPath(index: number) {
  if (index >= MAX_HATS - 1) return '/art/sprites/crown.webp';
  const hat = HATS[index % HATS.length] ?? HATS[0];
  return '/art/costumes/' + hat.id + '.webp';
}

/**
 * The pile of mastery hats on the pony's head. It sways, whips back with
 * every kick, and gets taller than is sensible.
 */
export class HatTower {
  readonly view = new Container();
  private readonly worn: Worn[] = [];
  private readonly art: FuryArt;
  private whip = 0;
  private started = false;
  /** Glints that sweep up the pile, so a tall one reads as treasure. */
  private readonly sheen = new CostumeSheen();

  constructor(art: FuryArt) {
    this.art = art;
    this.view.filters = [this.sheen.filter];
  }

  /** How many hats are on the pile. */
  get count() {
    return this.worn.length;
  }

  private add(landed: boolean) {
    const texture = this.art.get(hatPath(this.worn.length));
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5, 0.92);
    sprite.scale.set(WIDTH / Math.max(1, texture.width));
    this.view.addChild(sprite);
    this.worn.push({ sprite, age: landed ? DROP : 0 });
  }

  /** Matches the pile to `count`. Hats earned mid-game fall from the sky. */
  wear(count: number) {
    while (this.worn.length > count) this.worn.pop()?.sprite.destroy();
    while (this.worn.length < count) this.add(!this.started);
    this.started = true;
  }

  /** Sways the pile; `kick` (0..1) whips it back. */
  update(time: number, dt: number, kick: number) {
    this.sheen.update('disco', time, false, false);
    this.sheen.filter.enabled = this.worn.length > 0;
    this.whip += (kick - this.whip) * Math.min(1, dt * 9);
    this.worn.forEach((hat, index) => {
      hat.age += dt;
      const fall = Math.max(0, 1 - hat.age / DROP);
      const settle = Math.max(0, 1 - (hat.age - DROP) / 0.25);
      const squash = fall > 0 ? 0 : Math.sin(settle * Math.PI) * 0.25;
      const sway = Math.sin(time * 2.3 + index * 0.55) * 0.9 * index;
      hat.sprite.position.set(
        sway - this.whip * index * 5,
        -index * STEP - fall * fall * 420,
      );
      hat.sprite.rotation =
        Math.sin(time * 2.3 + index * 0.55) * 0.03 * index -
        this.whip * 0.05 * index;
      const base = WIDTH / Math.max(1, hat.sprite.texture.width);
      hat.sprite.scale.set(base * (1 + squash), base * (1 - squash));
    });
  }
}
