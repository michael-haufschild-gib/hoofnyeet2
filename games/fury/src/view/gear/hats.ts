import { Container, Sprite } from 'pixi.js';
import {
  definePass,
  unownedPass,
} from '../../../../../packages/render/src/index';
import { HATS, MAX_HATS } from '../../sim/gear/rank';
import type { FuryArt } from '../art';

/** World units: how wide a hat is and how far each sits above the last. */
const WIDTH = 44;
const STEP = 15;
/** Seconds a new hat takes to fall onto the pile. */
const DROP = 0.55;

/**
 * Disco glints that sweep up the pile over the painted ink, leaving its
 * alpha as it was: a rainbow sweep, brighter on alternate facets.
 */
const SHEEN = definePass({
  id: 'hat-sheen',
  essential: false,
  glsl: `uniform float uTime;
void main() {
  vec4 source = texture(uTexture, vTextureCoord);
  vec3 c = source.rgb / max(source.a, 0.0001);
  float ink = smoothstep(0.13, 0.43, max(c.r, max(c.g, c.b)));
  vec2 uv = vUnit;
  float sweep = pow(max(0.0, sin((uv.x + uv.y * 0.55) * 8.0 - uTime * 1.8)), 22.0);
  float faceted = step(0.38, fract(uv.x * 12.0 + floor(uv.y * 11.0) * 0.37));
  vec3 rainbow = 0.65 + 0.35 * cos(vec3(0.0, 2.1, 4.2) + uv.y * 4.0 + uTime * 0.7);
  c += rainbow * sweep * (0.11 + 0.1 * faceted) * ink;
  finalColor = vec4(clamp(c, 0.0, 1.0) * source.a, source.a);
}
`,
  uniforms: { uTime: { value: 0, type: 'f32' } },
  mode: () => 'full',
});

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
  private readonly sheen = unownedPass(SHEEN);

  constructor(art: FuryArt) {
    this.art = art;
    this.view.filters = [this.sheen.filter];
    this.view.once('destroyed', () => this.sheen.dispose());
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
    this.sheen.uniforms.uTime = time;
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
