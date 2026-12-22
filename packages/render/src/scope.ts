/**
 * GPU scopes: the page, game, run and level lifetimes of @kiln/core#Scope,
 * plus what the render host must restore after a lost context (GpuOwner),
 * render targets it redraws, object pools and the stable picture textures.
 */

import {
  createScope,
  type MemoryBudget,
  type Releasable,
  type Scope,
} from '@kiln/core';
import { RenderTexture, type Texture, type WebGLRenderer } from 'pixi.js';

/** The lifetimes a render host keeps, each inside the one before. */
export type ScopeLevel = 'page' | 'game' | 'run' | 'level';

/**
 * A GPU resource its owner can rebuild: a scope that owns one calls
 * restore() with the renderer after every restore and recreate (on a
 * recreate the renderer is a new one), and dispose() at its end.
 */
export interface GpuOwner {
  /** Shown by live() and leak reports. */
  readonly label: string;
  /** GPU bytes it holds now, metered on the budget's 'gpu' line. */
  bytes(): number;
  /** Compiles or uploads ahead of play, under the loader (RenderHost.warm); may be async. */
  prepare?(renderer: WebGLRenderer): void | Promise<void>;
  /** Rebuilds what the lost context dropped on `renderer`. May be async; the gate waits. */
  restore(renderer: WebGLRenderer): void | Promise<void>;
  dispose(): void;
}

/** A render target a scope keeps drawn: redraw() runs at once and after every restore. */
export interface TargetSpec {
  /** Width in px. */
  readonly w: number;
  /** Height in px. */
  readonly h: number;
  readonly label: string;
  redraw(target: RenderTexture): void;
}

/** Objects kept for reuse, at most `cap` of them idle; freed with their scope. */
export interface Pool<T> {
  /** An idle object, or a new one. */
  get(): T;
  /** Hands `item` back: kept while fewer than cap are idle, freed otherwise. */
  put(item: T): void;
  /** Objects idle now. */
  readonly idle: number;
  readonly cap: number;
}

/**
 * A Scope that also knows the GPU: owners it restores, targets it redraws,
 * pools, the stable texture of each picture, and the bytes it holds.
 */
export interface GpuScope<Id extends string = string> extends Scope {
  /** Takes ownership as Scope.own does; a GpuOwner is also restored after every loss. */
  own<T extends Releasable>(resource: T): T;
  /**
   * The one Texture of picture `id` for the host's life: the placeholder
   * until its group is resident, then its picture (UploadQueue.group).
   */
  texture(id: Id): Texture;
  /** A render target this scope owns, drawn now (or once the gate opens) and after every restore. */
  target(spec: TargetSpec): RenderTexture;
  /** A pool this scope owns, of objects made by `make`, freed with it. */
  pool<T extends Releasable>(make: () => T, cap: number): Pool<T>;
  child(name: string): GpuScope<Id>;
  /** GPU bytes held in this subtree: owners' bytes() and targets. */
  bytes(): number;
}

/** What scopes need from their host. */
export interface ScopeHost<Id extends string> {
  texture(id: Id): Texture;
  /** True while the renderer draws: targets draw at once, else at the next restore. */
  drawable(): boolean;
  /** A scope ended: its budget line goes. */
  ended(name: string): void;
}

/** One render target and how to draw it. */
interface Target {
  readonly spec: TargetSpec;
  readonly texture: RenderTexture;
}

/** Frees a resource the way it frees itself. */
function release(resource: Releasable): void {
  if ('dispose' in resource) resource.dispose();
  else resource.destroy();
}

/** True for a resource that also restores itself. */
function isOwner(resource: Releasable): resource is Releasable & GpuOwner {
  return (
    typeof Reflect.get(resource, 'restore') === 'function' &&
    typeof Reflect.get(resource, 'bytes') === 'function'
  );
}

/** A pool owned by a scope. */
class ScopePool<T extends Releasable> implements Pool<T> {
  readonly label = 'pool';
  readonly cap: number;
  private readonly make: () => T;
  private readonly items: T[] = [];
  private done = false;

  constructor(make: () => T, cap: number) {
    if (!Number.isSafeInteger(cap) || cap < 0)
      throw new RangeError(
        `[AGENT FIX]: a pool cap is a whole number, 0 or more, not ${cap}.`,
      );
    this.make = make;
    this.cap = cap;
  }

  get idle(): number {
    return this.items.length;
  }

  get(): T {
    return this.items.pop() ?? this.make();
  }

  put(item: T): void {
    if (this.done || this.items.length >= this.cap) release(item);
    else this.items.push(item);
  }

  dispose(): void {
    this.done = true;
    for (const item of this.items.splice(0)) release(item);
  }
}

/** One scope of the host's tree, over a core Scope. */
export class GpuScopeNode<Id extends string> implements GpuScope<Id> {
  private readonly inner: Scope;
  private readonly charge: string;
  private readonly host: ScopeHost<Id>;
  private readonly parent: GpuScopeNode<Id> | null;
  private owners: GpuOwner[] = [];
  private targets: Target[] = [];
  private children: GpuScopeNode<Id>[] = [];

  constructor(
    inner: Scope,
    host: ScopeHost<Id>,
    parent: GpuScopeNode<Id> | null,
  ) {
    this.inner = inner;
    this.charge = `render:${inner.name}`;
    this.host = host;
    this.parent = parent;
    inner.onDispose(() => this.retire());
  }

  get name(): string {
    return this.inner.name;
  }

  get disposed(): boolean {
    return this.inner.disposed;
  }

  own<T extends Releasable>(resource: T): T {
    this.inner.own(resource);
    if (!this.disposed && isOwner(resource)) this.owners.push(resource);
    return resource;
  }

  onDispose(fn: () => void): () => void {
    return this.inner.onDispose(fn);
  }

  child(name: string): GpuScopeNode<Id> {
    const node = new GpuScopeNode(this.inner.child(name), this.host, this);
    if (!node.disposed) this.children.push(node);
    return node;
  }

  live(): string[] {
    return this.inner.live();
  }

  dispose(): void {
    this.inner.dispose();
  }

  texture(id: Id): Texture {
    return this.host.texture(id);
  }

  target(spec: TargetSpec): RenderTexture {
    const texture = RenderTexture.create({
      // Match Pixi's resize rounding even on the first allocation of a scaled target.
      width: Math.max(1, Math.round(spec.w)),
      height: Math.max(1, Math.round(spec.h)),
      label: spec.label,
    });
    texture.source.autoGarbageCollect = false;
    this.inner.own({ label: spec.label, dispose: () => texture.destroy(true) });
    if (this.disposed) return texture;
    this.targets.push({ spec, texture });
    if (this.host.drawable()) spec.redraw(texture);
    return texture;
  }

  pool<T extends Releasable>(make: () => T, cap: number): Pool<T> {
    return this.inner.own(new ScopePool(make, cap));
  }

  bytes(): number {
    let total = this.ownBytes();
    for (const child of this.children) total += child.bytes();
    return total;
  }

  /** Refresh each owner's line without materializing a new tree at every draw. */
  meter(budget: MemoryBudget): void {
    budget.hold(this.charge, 'gpu', this.ownBytes());
    for (const child of this.children) child.meter(budget);
  }

  /** Bytes of this scope alone, its children left out. */
  ownBytes(): number {
    let total = 0;
    for (const owner of this.owners) total += owner.bytes();
    for (const { texture } of this.targets) {
      const { pixelWidth, pixelHeight } = texture.source;
      total += pixelWidth * pixelHeight * 4;
    }
    return total;
  }

  /** This scope and every live one under it, parents first. */
  tree(): GpuScopeNode<Id>[] {
    return [this, ...this.children.flatMap((child) => child.tree())];
  }

  /** Restores this scope's owners on `renderer`, in the order they were owned. */
  async restoreOwners(renderer: WebGLRenderer): Promise<void> {
    for (const owner of this.owners) await owner.restore(renderer);
  }

  /** Prepares this scope's owners that can, in the order they were owned. */
  async prepareOwners(renderer: WebGLRenderer): Promise<void> {
    for (const owner of this.owners) await owner.prepare?.(renderer);
  }

  /** Redraws this scope's targets. */
  redrawTargets(): void {
    for (const { spec, texture } of this.targets) spec.redraw(texture);
  }

  private retire(): void {
    this.owners = [];
    this.targets = [];
    this.children = [];
    this.parent?.forget(this);
    this.host.ended(this.name);
  }

  private forget(node: GpuScopeNode<Id>): void {
    this.children = this.children.filter((child) => child !== node);
  }
}

/** The level each scope level lives inside. */
const PARENT = {
  game: 'page',
  run: 'game',
  level: 'run',
} as const satisfies Record<Exclude<ScopeLevel, 'page'>, ScopeLevel>;

/**
 * The host's page, game, run and level scopes. Asking for a level whose
 * scope was disposed starts a fresh one. Again replaces only the level.
 */
export class ScopeTree<Id extends string> {
  readonly page: GpuScopeNode<Id>;
  private readonly current = new Map<ScopeLevel, GpuScopeNode<Id>>();
  private readonly levelEnded: (retry: boolean) => void;

  constructor(host: ScopeHost<Id>, levelEnded: (retry: boolean) => void) {
    this.page = new GpuScopeNode(createScope('page'), host, null);
    this.levelEnded = levelEnded;
  }

  /** The live scope at `level`, started (with its parents) when there is none. */
  scope(level: ScopeLevel): GpuScopeNode<Id> {
    if (level === 'page') return this.page;
    const known = this.current.get(level);
    if (known !== undefined && !known.disposed) return known;
    const node = this.scope(PARENT[level]).child(level);
    if (level === 'level')
      node.onDispose(() => this.levelEnded(this.current.get('level') !== node));
    this.current.set(level, node);
    return node;
  }

  /** Give idle surfaces a successor before retiring the owners. Even an interrupted retry ends with its run. */
  retryLevel(): void {
    const old = this.current.get('level');
    this.current.delete('level');
    this.scope('level');
    old?.dispose();
  }

  /** Every resource the live scope at `level` holds (the page's by default); [] once it ended. */
  live(level: ScopeLevel = 'page'): string[] {
    const node = level === 'page' ? this.page : this.current.get(level);
    return node === undefined || node.disposed ? [] : node.live();
  }

  /** Prepares every owner that can, parents first (RenderHost.warm). */
  async prepare(renderer: WebGLRenderer): Promise<void> {
    for (const node of this.page.tree()) await node.prepareOwners(renderer);
  }

  /** Restores every owner, then redraws every target, parents first. */
  async restore(renderer: WebGLRenderer): Promise<void> {
    const nodes = this.page.tree();
    for (const node of nodes) await node.restoreOwners(renderer);
    for (const node of nodes) node.redrawTargets();
  }
}
