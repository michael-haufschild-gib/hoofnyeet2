import { Container, Matrix, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import {
  definePass,
  type Pass,
  unownedPass,
} from '../../../../../packages/render/src/index';
import { KNOCKOUT_CUES } from '../../content/finish';
import { CLIMATE } from '../../content/climate';
import { sunStop } from '../../sim/content/realms';
import { venueAt } from '../../sim/content/venues';
import { SPECIAL_TICKS } from '../../sim/combat/special';
import { DETONATION_TICKS } from '../../sim/combat/detonation';
import type { FuryState, Side } from '../../sim/types/types';
import { KNOCKOUT_TIME } from '../../sim/tuning';
import { hatsWorn, MAX_HATS } from '../../sim/gear/rank';
import type { FuryArt } from '../art';
import { FittedBrim, HAT_PIVOT, rankHat } from '../outfit/brims';
import type { CoatPainter } from '../pony/coats';
import type { FuryStage } from '../stage';

/** World units: how wide a hat is and how far each sits above the last. */
const WIDTH = 44;
const STEP = 15;
/** Seconds a new hat takes to fall onto the pile. */
const DROP = 0.55;
const SETTLE = 0.25;
/** The cap drifts away just before it fades. Let the hats rise behind it. */
const RELEASE = 153;
const UNFOLD = 45;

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
  readonly sprite: Sprite | FittedBrim;
  readonly scale: number;
  press: number;
  speed: number;
  /** Seconds since it was added; a hat is in the air until DROP. */
  age: number;
}

/**
 * The pile of mastery hats on the pony's head. It sways, whips back with
 * every kick, and gets taller than is sensible.
 */
export class HatTower {
  readonly view = new Container();
  private readonly worn: Worn[] = [];
  private readonly art: FuryArt;
  private readonly stage?: Pick<FuryStage, 'layout'>;
  private landing = -1;
  private started = false;
  /** Glints that sweep up the pile, so a tall one reads as treasure. */
  private readonly sheen: Pass<typeof SHEEN.uniforms>;

  constructor(
    art: FuryArt,
    stage?: Pick<FuryStage, 'layout'>,
    host?: CoatPainter,
  ) {
    this.stage = stage;
    this.art = art;
    // Even the first verdict can award a hat. Keep the shader warm on restore too.
    this.sheen = host
      ? host.passes.use(SHEEN, host.scope('level'))
      : unownedPass(SHEEN);
    if (host) void this.sheen.prepare?.(host.renderer);
    else this.view.once('destroyed', () => this.sheen.dispose());
    this.view.filters = [this.sheen.filter];
  }

  /** The flying copies pivot on their centres. Remove the camera and carry over the tilt and the fold. */
  loose(rig: Container, facing: Side) {
    const local = rig.getGlobalTransform().invert();
    const m = new Matrix();
    return this.worn.map(({ sprite }) => {
      sprite.getGlobalTransform(m).prepend(local);
      const { texture } = sprite;
      const centre = (0.5 - HAT_PIVOT) * texture.height;
      return {
        texture,
        x: facing * (m.tx + centre * m.c),
        y: m.ty + centre * m.d,
        width: texture.width * Math.hypot(m.a, m.b),
        height: texture.height * Math.hypot(m.c, m.d),
        rotation: facing * Math.atan2(m.b, m.a),
        flip: facing,
        blood: 0xffd23f,
      };
    });
  }

  private add(landed: boolean) {
    const sprite = rankHat(this.art, this.worn.length, landed);
    const scale = WIDTH / Math.max(1, sprite.texture.width);
    sprite.scale.set(scale);
    this.view.addChild(sprite);
    this.worn.push({
      sprite,
      scale,
      age: landed ? DROP + SETTLE : 0,
      press: 0,
      speed: 0,
    });
  }

  /** The new hat only drops once the judges have awarded it. */
  wear(s: FuryState) {
    const pending =
      s.phase === 'clear' && s.time - s.since < KNOCKOUT_TIME + 0.8;
    const count = hatsWorn(pending ? s.checkpoint.tally.style : s.tally.style);
    if (this.started && count === this.worn.length) return;
    while (this.worn.length > count) this.worn.pop()?.sprite.destroy();
    while (this.worn.length < count) this.add(!this.started);
    this.started = true;
    this.sheen.filter.enabled = this.worn.length > 0;
  }

  /** A short stack during the turns leaves room for the feet. It opens on the dive. @hot */
  private compression(s: FuryState, kick: number, bow: number) {
    const takeoff = s.meter.detonationTick;
    if (takeoff !== undefined) this.landing = takeoff + DETONATION_TICKS;
    const special = s.meter.special ? 0.62 : 0;
    const tap = Math.max(bow, special + (1 - special) * (kick * 0.53));
    if (this.landing < 0) return tap;
    const after = s.step - this.landing;
    if (
      after >= RELEASE + UNFOLD ||
      s.phase === 'clear' ||
      s.phase === 'travel'
    ) {
      this.landing = -1;
      return tap;
    }
    if (after < 0)
      return Math.max(tap, 0.89 - 0.42 * ease.smoothstep((after + 25) / 18));
    return Math.max(tap, 1 - ease.smoothstep((after - RELEASE) / UNFOLD));
  }

  /** The reversed tower bends clear of the keys immediately on a phone turn. Keep its spring state through the cut. @hot */
  private bend(reach: number) {
    const l = this.stage?.layout;
    if (!l?.roof) return 0;
    const edge = l.board.split ? l.ground : l.sky.bout.top;
    const room = (edge - l.roof) / l.zoom;
    return reach * ease.linear((350 - room) / 120);
  }

  /** At touchdown the crown flops over the shoulders, leaving the laughing cloud above it. @hot */
  update(s: FuryState, time: number, dt: number, kick: number) {
    if (!this.worn.length) return;
    this.sheen.uniforms.uTime = time;
    const salute = bowsForMill(s);
    const bow = timeUnderCrown(s, salute);
    const vault = underVault(s);
    const reach = Math.max(
      (this.worn.length - 1) / (MAX_HATS - 1),
      salute ? bow : vault,
    );
    const tuck = Math.max(vault, underCast(s));
    const load =
      this.compression(s, kick, Math.max(bow, 0.86 * tuck)) *
      (0.46 + 0.54 * reach);
    const after = s.step - this.landing;
    const landing =
      this.landing < 0
        ? 0
        : ease.smoothstep((after + 4) / 12) *
          (1 - ease.smoothstep((after - RELEASE + 7) / UNFOLD));
    const bend = this.bend(reach);
    const fold = Math.max(bow, landing, tuck, 0.5 * bend);
    this.view.rotation = -0.42 * vault;
    this.view.scale.y = 1 - (salute ? 0.5 : 0.39) * fold * reach;
    let y = 0;
    for (let i = 0; i < this.worn.length; i++) {
      const hat = this.worn[i];
      if (!hat) continue;
      recoil(hat, load, dt * (64 - i * 3.5));
      const press = Math.max(hat.press, bend);
      const drag = press - hat.speed * 0.82;
      const flop = fold * reach * drag;
      const sway = Math.sin(time * 2.3 + i * 0.55) * (1 - press * 0.78);
      const tier = i / (MAX_HATS - 1);
      const x = sway * 0.9 - drag * (2 + tier * 2) - flop * (3.5 - tier);
      if (i) y -= STEP - press * 11.4 - flop * (2.4 + 3.25 * tier);
      const fall = drop(hat, dt);
      hat.sprite.position.set(x * i, y - fall);
      hat.sprite.rotation =
        rock(hat, i, sway) -
        drag * tier * 0.47 -
        flop * tier * (3.03 - 1.78 * tier);
    }
  }
}

/** Even half a tower can catch a passing eye. Duck on takeoff and let the top brim trail the landing. @hot */
function underVault(s: FuryState) {
  if (s.phase !== 'boss') return 0;
  for (const e of s.enemies) {
    const arc = e.path;
    if (e.kind !== 'boss' || arc.type !== 'arc' || arc.from * arc.to >= 0)
      continue;
    const t = (s.time - arc.at) / arc.span;
    return ease.smoothstep(5 * Math.min(t, 1 - t));
  }
  return 0;
}

/** The crown folds behind the ears, then springs up as the last performer leaves. @hot */
function underCast(s: FuryState) {
  const { special, guard } = s.meter;
  if (special?.footwork)
    return ease.smoothstep((s.step - special.startTick) / 20);
  if (!special && guard?.footwork)
    return ease.smoothstep((guard.untilTick - s.step - 20) / 54);
  if (special?.id !== 'orbital') return 0;
  const dt = s.step - special.startTick;
  return (
    ease.smoothstep(dt / 26) *
    ease.smoothstep((SPECIAL_TICKS.orbital - dt) / 38)
  );
}

/** Bow out of the crest's way before the next hat drops. @hot */
function timeUnderCrown(s: FuryState, salute: boolean) {
  if (s.phase !== 'clear') return 0;
  // Even a half stack can hide the mill. Rise sooner to catch an incoming hat.
  const award = hatsWorn(s.tally.style) > hatsWorn(s.checkpoint.tally.style);
  const release = salute ? (award ? 1.94 : KNOCKOUT_CUES.hat + 0.18) : 1.34;
  const age = s.time - s.since;
  return (
    ease.smoothstep(age / 0.22) * (1 - ease.smoothstep((age - release) / 0.42))
  );
}

/** The bottom bun rocks on the sloping visor. The tiers above can swing freely. @hot */
function rock(hat: Worn, tier: number, sway: number) {
  return tier ? sway * 0.03 * tier : -0.135 + hat.speed * 0.065;
}

/** Each brim springs back against its neighbour. An implicit step stays stable when frames are missed. @hot */
function recoil(hat: Worn, load: number, step: number) {
  if (step <= 0) return;
  const gap = load - hat.press;
  if (Math.abs(gap) + Math.abs(hat.speed) < 0.001) {
    hat.press = load;
    hat.speed = 0;
    return;
  }
  hat.speed = (hat.speed + step * gap) / (1 + step * (0.94 + step));
  hat.press += hat.speed * step;
}

/** Only a newly earned hat squashes as it hits the pile. @hot */
function drop(hat: Worn, dt: number) {
  if (hat.age >= DROP + SETTLE) return 0;
  hat.age += dt;
  const fall = Math.max(0, 1 - hat.age / DROP);
  const settle = Math.max(0, 1 - (hat.age - DROP) / SETTLE);
  const squash = fall > 0 ? 0 : Math.sin(settle * Math.PI) * 0.25;
  hat.sprite.scale.set(hat.scale * (1 + squash), hat.scale * (1 - squash));
  const gap = fall * fall * 420;
  if (hat.sprite instanceof FittedBrim) hat.sprite.approach(gap);
  return gap;
}

function bowsForMill(s: FuryState) {
  return (
    s.phase === 'clear' &&
    venueAt(s.route, s.stop).level === CLIMATE.level &&
    !sunStop(s.route, s.stop)
  );
}

/** A Rampage at the verdict folds its wings for the same bow as the tallest crown. */
export function millSalute(s: FuryState) {
  return bowsForMill(s) ? timeUnderCrown(s, true) : 0;
}
