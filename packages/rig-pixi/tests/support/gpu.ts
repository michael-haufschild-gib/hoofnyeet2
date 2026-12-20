/**
 * What bake draws with, without a GPU: a GpuScope over a core Scope that
 * keeps its render targets and redraws them on restore(), a pass registry
 * whose uses carry real Pixi filters, and a renderer that records each
 * render call instead of drawing.
 */

import {
  createScope,
  type Releasable,
  type Scope,
} from '../../../core/src/index.ts';
import type {
  GpuScope,
  Pass,
  PassHandle,
  PassRegistry,
  PassUniforms,
  Pool,
  TargetSpec,
} from '../../../render/src/index.ts';
import {
  Filter,
  type Rectangle,
  RenderTexture,
  type RenderOptions,
  Sprite,
  Texture,
  UniformGroup,
} from 'pixi.js';

/** A GpuScope that draws its targets at once while `drawable`, and again on restore(). */
export class TestGpuScope implements GpuScope {
  /** False: targets wait for restore(), as while a context is lost. */
  drawable = true;
  private readonly inner: Scope;
  private readonly targets: { spec: TargetSpec; texture: RenderTexture }[] = [];

  constructor(inner: Scope = createScope('level')) {
    this.inner = inner;
  }

  get name(): string {
    return this.inner.name;
  }

  get disposed(): boolean {
    return this.inner.disposed;
  }

  own<T extends Releasable>(resource: T): T {
    return this.inner.own(resource);
  }

  onDispose(fn: () => void): () => void {
    return this.inner.onDispose(fn);
  }

  child(name: string): TestGpuScope {
    return new TestGpuScope(this.inner.child(name));
  }

  live(): string[] {
    return this.inner.live();
  }

  dispose(): void {
    this.inner.dispose();
  }

  texture(id: string): Texture {
    throw new Error(`the test scope has no picture ${id}`);
  }

  target(spec: TargetSpec): RenderTexture {
    const texture = RenderTexture.create({
      width: spec.w,
      height: spec.h,
      label: spec.label,
    });
    this.inner.own({ label: spec.label, dispose: () => texture.destroy(true) });
    this.targets.push({ spec, texture });
    if (this.drawable) spec.redraw(texture);
    return texture;
  }

  pool<T extends Releasable>(make: () => T, cap: number): Pool<T> {
    return { get: make, put: () => undefined, idle: 0, cap };
  }

  bytes(): number {
    return this.targets.reduce((sum, { spec }) => sum + spec.w * spec.h * 4, 0);
  }

  /** Redraws every target, as the host does once a lost context is back. */
  restore(): void {
    this.drawable = true;
    for (const { spec, texture } of this.targets) spec.redraw(texture);
  }
}

/** A pass registry whose uses hold a real Filter over the pass's uniforms (no program: nothing draws). */
export class TestPasses implements PassRegistry {
  private readonly ids: string[] = [];

  use<U extends PassUniforms, P extends string>(
    pass: PassHandle<U, P>,
    scope: GpuScope,
  ): Pass<U, P> {
    const group = new UniformGroup(structuredClone(pass.uniforms));
    const filter = new Filter({ resources: { passUniforms: group } });
    this.ids.push(pass.id);
    return scope.own({
      id: pass.id,
      filter,
      uniforms: group.uniforms,
      mode: 'full',
      label: `pass:${pass.id}`,
      bytes: () => 0,
      restore: () => undefined,
      dispose: () => filter.destroy(),
    });
  }

  live(): string[] {
    return this.ids.map((id) => `${id}:full`);
  }
}

/** One render call: what was drawn, through which filters, into what, with which uniforms. */
export interface Drawn {
  readonly texture: Texture | null;
  readonly filters: readonly Filter[];
  readonly target: unknown;
  readonly area: Rectangle | undefined;
  readonly clear: unknown;
  readonly uniforms: Record<string, unknown>;
}

/** A renderer that records every render call. */
export class RecordingRenderer {
  readonly drawn: Drawn[] = [];

  render(options: RenderOptions): void {
    const container = options.container;
    const filters = container.filters ?? [];
    const list = Array.isArray(filters) ? [...filters] : [filters];
    const group: unknown = list[0]?.resources.passUniforms;
    this.drawn.push({
      texture: container instanceof Sprite ? container.texture : null,
      filters: list,
      target: options.target,
      area: container.filterArea?.clone(),
      clear: options.clear,
      uniforms:
        group instanceof UniformGroup ? structuredClone(group.uniforms) : {},
    });
  }
}
