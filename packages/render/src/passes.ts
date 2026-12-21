/**
 * Passes: full-screen or per-container filters declared once with
 * definePass and drawn through the host's PassRegistry, which sets each
 * one's mode from the quality tier. Essential passes never turn off.
 */

import type { Signal, Tier } from '@kiln/core';
import {
  type ExtractUniformObject,
  Filter,
  GlProgram,
  RenderTexture,
  Sprite,
  Texture,
  type TextureSource,
  UniformGroup,
  type UniformData,
  type WebGLRenderer,
} from 'pixi.js';
import { unlinkedDuring } from './restore.ts';
import { filterPlanes } from './pixi-patches.ts';
import type { GpuOwner, GpuScope } from './scope.ts';
import { PASS_VERTEX, passHeader } from './shader-kit.ts';

/** How a pass draws at a tier: its full program, its KILN_CHEAP program, or not at all. */
export type PassMode = 'full' | 'cheap' | 'off';

/** A pass's uniforms, by GLSL name: each one's starting value and type, as Pixi's UniformGroup takes them. */
export type PassUniforms = Readonly<Record<string, UniformData>>;

/** What definePass takes. */
export interface PassSpec<U extends PassUniforms, P extends string = string> {
  /** Unique among the game's passes: the filter's label and the program's name. */
  readonly id: P;
  /** True for a pass the picture needs at every tier (a tone or the damage vignette): it never turns off. */
  readonly essential: boolean;
  /** A softened backdrop or a temporary composite around it, both behind the actors. */
  readonly plane?: 'distant' | 'scene';
  /**
   * The fragment stage after the kit's header (shader-kit.ts#passHeader):
   * its own uniforms and main(), reading the kit's varyings and uTexture,
   * writing finalColor; `#ifdef KILN_CHEAP` marks what the cheap mode skips.
   */
  readonly glsl: string;
  /** Starting values and types; each use() gets its own copy. */
  readonly uniforms: U;
  /**
   * The fragment stage's float precision, mediump unless given: highp for
   * a pass whose coordinates or noise need full floats, which every WebGL2
   * fragment stage has.
   */
  readonly precision?: 'mediump' | 'highp';
  /** Extra sampler2D uniforms the GLSL reads, each bound to a white texture until the caller sets `filter.resources[name]`. */
  readonly samplers?: readonly string[];
  /** The mode at each tier; asked once per tier when the pass is defined. */
  mode(tier: Tier): PassMode;
}

/** A defined pass: what PassRegistry.use draws. */
export interface PassHandle<U extends PassUniforms, P extends string = string> {
  readonly id: P;
  readonly essential: boolean;
  /** Which background plane the pass draws, as in PassSpec. */
  readonly plane?: PassSpec<U>['plane'];
  /** The mode at each tier, fixed by definePass. */
  readonly modes: Readonly<Record<Tier, PassMode>>;
  /** The complete fragment stage of each mode, GLSL ES 3.00. */
  readonly fragment: Readonly<Record<'full' | 'cheap', string>>;
  readonly uniforms: U;
  readonly precision: 'mediump' | 'highp';
  /** Extra sampler2D uniforms, as PassSpec.samplers. */
  readonly samplers?: readonly string[];
}

/** One use of a pass: its filter goes in a container's filters, its uniforms are written in frame(). */
export interface Pass<
  U extends PassUniforms,
  P extends string = string,
> extends GpuOwner {
  readonly id: P;
  readonly filter: Filter;
  /** The live uniform values, by GLSL name. */
  readonly uniforms: ExtractUniformObject<U>;
  /** The mode drawn at the host's quality tier now. */
  readonly mode: PassMode;
}

/** The host's passes: every use of a pass, kept at the mode the quality tier gives it. */
export interface PassRegistry {
  /**
   * A use of `pass` owned by `scope`, drawn at the mode of the tier now
   * and moved with every tier change. Checks the handle's modes as
   * definePass does, so a handle written by hand cannot turn an essential
   * pass off.
   */
  use<U extends PassUniforms, P extends string>(
    pass: PassHandle<U, P>,
    scope: GpuScope,
  ): Pass<U, P>;
  /** Every pass in use, as `id:mode`, in the order they were made. */
  live(): string[];
}

const TIERS = [0, 1, 2, 3] as const satisfies readonly Tier[];

/**
 * A pass, checked: its id is not empty, its mode is one of the three at
 * every tier, and an essential pass is 'off' at none (an [AGENT FIX] Error
 * otherwise). Its GLSL is wrapped in the kit's header now; it compiles at
 * RenderHost.warm or its first draw.
 */
export function definePass<U extends PassUniforms, const P extends string>(
  spec: PassSpec<U, P>,
): PassHandle<U, P> {
  if (spec.id.trim() === '')
    throw new Error(
      '[AGENT FIX]: a pass needs an id: definePass({ id: ... }).',
    );
  const modes = {
    0: spec.mode(0),
    1: spec.mode(1),
    2: spec.mode(2),
    3: spec.mode(3),
  };
  checkModes(spec.id, spec.essential, modes);
  return Object.freeze({
    id: spec.id,
    essential: spec.essential,
    plane: spec.plane,
    modes: Object.freeze(modes),
    fragment: Object.freeze({
      full: passHeader(false) + spec.glsl,
      cheap: passHeader(true) + spec.glsl,
    }),
    uniforms: spec.uniforms,
    precision: spec.precision ?? 'mediump',
    samplers: Object.freeze([...(spec.samplers ?? [])]),
  });
}

/**
 * Throws an [AGENT FIX] Error unless every tier's mode is 'full', 'cheap'
 * or 'off', and none is 'off' for an essential pass.
 */
function checkModes<P extends string>(
  id: P,
  essential: boolean,
  modes: Readonly<Record<Tier, PassMode>>,
): void {
  for (const tier of TIERS) {
    const mode: unknown = modes[tier];
    if (mode !== 'full' && mode !== 'cheap' && mode !== 'off')
      throw new Error(
        `[AGENT FIX]: pass ${id} gives mode ${String(mode)} at tier ${tier}; mode() returns 'full', 'cheap' or 'off'.`,
      );
    if (essential && mode === 'off')
      throw new Error(
        `[AGENT FIX]: pass ${id} is essential but its mode at tier ${tier} is 'off'; an essential pass draws at every tier, so return 'cheap' there (or make it not essential).`,
      );
  }
}

/** The program of `pass` in `mode` ('off' keeps the full one, unused). */
function programOf(pass: PassHandle<PassUniforms>, mode: PassMode): GlProgram {
  return GlProgram.from({
    name: `pass-${pass.id}${mode === 'cheap' ? '-cheap' : ''}`,
    vertex: PASS_VERTEX,
    fragment: pass.fragment[mode === 'cheap' ? 'cheap' : 'full'],
    preferredFragmentPrecision: pass.precision,
  });
}

/** Side of the probe a pass compiles on. */
const PROBE = 16;

/** One use of a pass, a GpuOwner of its scope. */
class PassUse<U extends PassUniforms, P extends string> implements Pass<U, P> {
  readonly filter: Filter;
  readonly uniforms: ExtractUniformObject<U>;
  private readonly pass: PassHandle<U, P>;
  private readonly forget: (use: PassUse<PassUniforms, string>) => void;
  private current: PassMode;

  constructor(
    pass: PassHandle<U, P>,
    tier: Tier,
    forget: (use: PassUse<PassUniforms, string>) => void,
  ) {
    this.pass = pass;
    this.forget = forget;
    const group = new UniformGroup(structuredClone(pass.uniforms));
    this.uniforms = group.uniforms;
    this.current = pass.modes[tier];
    // An empty group would share Pixi's cached sync code with the filter's own uniforms and break it (TypeError at bind).
    const resources: Record<string, UniformGroup | TextureSource> =
      Object.keys(pass.uniforms).length > 0 ? { passUniforms: group } : {};
    for (const name of pass.samplers ?? [])
      resources[name] = Texture.WHITE.source;
    this.filter = new Filter({
      glProgram: programOf(pass, this.current),
      resources,
      resolution: 'inherit',
    });
    this.filter.enabled = this.current !== 'off';
    filterPlanes.set(this.filter, pass.plane ?? 'actor');
  }

  get id(): P {
    return this.pass.id;
  }

  get label(): string {
    return `pass:${this.pass.id}`;
  }

  get mode(): PassMode {
    return this.current;
  }

  /** Draws at the mode `tier` gives this pass. */
  tier(tier: Tier): void {
    this.show(this.pass.modes[tier]);
  }

  bytes(): number {
    return 0;
  }

  /**
   * Compiles the program of every mode a tier gives this pass, by drawing
   * a 16 px probe through it into a scratch target, so no frame of play
   * waits on a compile. Throws when a program did not link (a GLSL error,
   * or a driver that lost it: pixijs/pixijs#12281).
   */
  prepare(renderer: WebGLRenderer): void {
    const used = new Set(Object.values(this.pass.modes));
    const kept = this.current;
    const failed = unlinkedDuring(renderer.gl, () => {
      for (const mode of ['full', 'cheap'] as const)
        if (used.has(mode)) this.probe(renderer, mode);
    });
    this.show(kept);
    if (failed > 0)
      throw new Error(
        `pass ${this.pass.id}: ${failed} shader programs did not link; Pixi logged the GLSL errors above.`,
      );
  }

  restore(renderer: WebGLRenderer): void {
    this.prepare(renderer);
  }

  dispose(): void {
    this.forget(this);
    filterPlanes.delete(this.filter);
    this.filter.destroy();
  }

  private show(mode: PassMode): void {
    this.current = mode;
    this.filter.glProgram = programOf(this.pass, mode);
    this.filter.enabled = mode !== 'off';
  }

  private probe(renderer: WebGLRenderer, mode: 'full' | 'cheap'): void {
    this.show(mode);
    const sprite = new Sprite(Texture.WHITE);
    sprite.setSize(PROBE, PROBE);
    sprite.filters = [this.filter];
    const target = RenderTexture.create({ width: PROBE, height: PROBE });
    try {
      renderer.render({ container: sprite, target, clear: true });
    } finally {
      sprite.filters = null;
      sprite.destroy();
      target.destroy(true);
    }
  }
}

/**
 * A use of `pass` for a view no render host reaches: drawn at the mode of
 * `tier` (0 unless given) and checked as RenderHost.passes.use checks a
 * handle, but owned by no scope and moved by no tier change, so its caller
 * disposes it. RenderHost.warm does not compile it; its first draw does.
 */
export function unownedPass<U extends PassUniforms, P extends string>(
  pass: PassHandle<U, P>,
  tier: Tier = 0,
): Pass<U, P> {
  checkModes(pass.id, pass.essential, pass.modes);
  return new PassUse(pass, tier, () => undefined);
}

/** The registry behind RenderHost.passes. */
export class Passes implements PassRegistry {
  private readonly uses: PassUse<PassUniforms, string>[] = [];
  private readonly quality: Signal<Tier>;
  private readonly unsubscribe: () => void;

  constructor(quality: Signal<Tier>) {
    this.quality = quality;
    this.unsubscribe = quality.subscribe((tier) => {
      for (const use of this.uses) use.tier(tier);
    });
  }

  use<U extends PassUniforms, P extends string>(
    pass: PassHandle<U, P>,
    scope: GpuScope,
  ): Pass<U, P> {
    checkModes(pass.id, pass.essential, pass.modes);
    const made = new PassUse(pass, this.quality.get(), (use) => {
      const index = this.uses.indexOf(use);
      if (index >= 0) this.uses.splice(index, 1);
    });
    this.uses.push(made);
    return scope.own(made);
  }

  live(): string[] {
    return this.uses.map((use) => `${use.id}:${use.mode}`);
  }

  /** Stops following the quality tier. */
  dispose(): void {
    this.unsubscribe();
  }
}
