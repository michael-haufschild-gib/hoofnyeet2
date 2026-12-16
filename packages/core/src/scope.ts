/**
 * Ownership scopes: a tree of lifetimes (page, game, run, level) that frees
 * everything it owns, children first and newest first, in one dispose().
 */

import { settleAll } from './settle.ts';

/** Something a scope can free: it has dispose(), or destroy() as Pixi objects do. */
export type Releasable = { dispose(): void } | { destroy(): void };

/** What a scope holds besides children: resources, and onDispose hooks. */
type Entry = Releasable | (() => void);

/**
 * A lifetime that owns resources and child scopes. dispose() frees the
 * children (newest first), then the resources and onDispose hooks (newest
 * first); every one runs even if some throw, then the errors are rethrown.
 * A scope disposes once; whatever is handed to it later is freed at once,
 * so a load that finishes after its level ended cannot leak.
 */
export interface Scope {
  /** The path from the root, as `page/game/run`. */
  readonly name: string;
  readonly disposed: boolean;
  /** Takes ownership of `resource` (once) and returns it. */
  own<T extends Releasable>(resource: T): T;
  /** Runs `fn` on dispose; the returned function cancels that. */
  onDispose(fn: () => void): () => void;
  /** A child scope, disposed with this one or on its own. */
  child(name: string): Scope;
  /** Every resource still owned in this subtree, as `path:label`, for leak tests. */
  live(): string[];
  dispose(): void;
}

/** The label live() shows for a resource: its `label` (Pixi), else 'resource'. */
function labelOf(resource: Releasable): string {
  const label: unknown = Reflect.get(resource, 'label');
  return typeof label === 'string' && label !== '' ? label : 'resource';
}

/** Frees one entry: calls a hook, or frees a resource the way it frees itself. */
function release(entry: Entry): void {
  if (typeof entry === 'function') entry();
  else if ('dispose' in entry) entry.dispose();
  else entry.destroy();
}

/** One node of the scope tree. */
class ScopeNode implements Scope {
  readonly name: string;
  private readonly parent: ScopeNode | null;
  private readonly children: ScopeNode[] = [];
  private entries: Entry[] = [];
  private done = false;

  constructor(name: string, parent: ScopeNode | null, done: boolean) {
    this.name = name;
    this.parent = parent;
    this.done = done;
  }

  get disposed(): boolean {
    return this.done;
  }

  own<T extends Releasable>(resource: T): T {
    if (this.entries.includes(resource))
      throw new RangeError(
        `[AGENT FIX]: scope ${this.name} already owns this ${labelOf(resource)}; own each resource once, in the scope whose lifetime matches it.`,
      );
    if (this.done) release(resource);
    else this.entries.push(resource);
    return resource;
  }

  onDispose(fn: () => void): () => void {
    const hook = () => fn();
    if (this.done) hook();
    else this.entries.push(hook);
    return () => {
      this.entries = this.entries.filter((entry) => entry !== hook);
    };
  }

  child(name: string): Scope {
    const node = new ScopeNode(`${this.name}/${name}`, this, this.done);
    if (!this.done) this.children.push(node);
    return node;
  }

  live(): string[] {
    const own = this.entries.flatMap((entry) =>
      typeof entry === 'function' ? [] : [`${this.name}:${labelOf(entry)}`],
    );
    return [...own, ...this.children.flatMap((node) => node.live())];
  }

  dispose(): void {
    if (this.done) return;
    this.done = true;
    this.parent?.forget(this);
    const children = this.children.splice(0).reverse();
    const entries = this.entries.reverse();
    this.entries = [];
    settleAll(
      [...children.map((node) => () => node.dispose()), ...entries],
      release,
      `disposers of scope ${this.name}`,
    );
  }

  private forget(node: ScopeNode): void {
    const index = this.children.indexOf(node);
    if (index >= 0) this.children.splice(index, 1);
  }
}

/** A root scope named `name`; its children's names extend it. */
export function createScope(name: string): Scope {
  return new ScopeNode(name, null, false);
}
