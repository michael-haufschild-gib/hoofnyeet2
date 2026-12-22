/**
 * FakeRenderHost: @kiln/render's RenderHost without a GPU, for host and
 * game tests in node. It keeps the host's lifetimes (page, game, run and
 * level scopes, live()), its loss events, frame counts, upload groups,
 * budget fit and quality governor (govern, loaded; a dropped tier is a
 * floor); lose(), restore(), recreate() and fail() drive a loss. It is
 * shaped like RenderHost rather than importing it, as testkit's project
 * references core alone, and it has no canvas, renderer or stage.
 */

import {
  type BudgetPlan,
  createGovernor,
  createScope,
  type Governor,
  type MemoryBudget,
  type Scope,
  type Signal,
  type SignalSource,
  signal,
  type Tier,
  type ViewportInfo,
} from '../../../core/src/index.ts';

/** A lifetime of the host, as @kiln/render's ScopeLevel. */
type Level = 'page' | 'game' | 'run' | 'level';
/** What on() reports, as @kiln/render's RenderEvent. */
type Event = 'lost' | 'restored' | 'recreated' | 'failed' | 'work';
/** Where the fake renderer is, as @kiln/render's GpuState. */
type State = 'ready' | 'lost' | 'failed' | 'disposed';

const PARENT = { game: 'page', run: 'game', level: 'run' } as const;
const DOWN = { 0: 1, 1: 2, 2: 3, 3: 3 } as const satisfies Record<Tier, Tier>;

/** The fake's upload queue: groups resolve at once, or when release() lets them while `hold` is set. */
export class FakeUploads {
  /** While true, group() waits for release(). */
  hold = false;
  /** Every group() call, in order, with its loader flag. */
  readonly calls: [group: string, loader: boolean][] = [];
  readonly pendingBytes = 0;
  /** Backdrop offers, excluding withdrawals. */
  offers = 0;
  private readonly groups = new Set<string>();
  private held: (() => void)[] = [];

  /** Marks `group` resident, at once or once released. */
  async group(group: string, o: { readonly loader: boolean }): Promise<void> {
    this.calls.push([group, o.loader]);
    if (this.hold) await new Promise<void>((go) => this.held.push(go));
    this.groups.add(group);
  }

  /** Count a transition offer without retaining its texture. */
  stageBackdrop(texture: unknown): void {
    if (texture !== null) this.offers += 1;
  }

  /** Forgets `group`. */
  evict(group: string): void {
    this.groups.delete(group);
  }

  /** True once group() resolved for `group`, until evict(). */
  resident(group: string): boolean {
    return this.groups.has(group);
  }

  /** Opening files received under the loader. */
  openings = 0;
  readonly stageOpening = () => {
    this.openings += 1;
  };

  /** Lets every held group() finish. */
  release(): void {
    this.hold = false;
    for (const go of this.held.splice(0)) go();
  }
}

/** A RenderHost for node tests: real scopes and events, counted frames, no GPU. */
export class FakeRenderHost {
  readonly uploads = new FakeUploads();
  /** render() calls. */
  frames = 0;
  /** render() calls that drew: ready and invalidated. */
  draws = 0;
  /** Canvases made: 1, and one more per recreate(). */
  canvases = 1;
  /** warm() calls. */
  warms = 0;
  /** The latest resize(), or null. */
  view: Pick<ViewportInfo, 'width' | 'height' | 'dpr'> | null = null;
  failure: string | null = null;
  private current: State = 'ready';
  private dirty = true;
  private readonly tier: SignalSource<Tier>;
  private readonly governor: Governor;
  private floor: Tier = 0;
  private readonly budget: MemoryBudget | null;
  private readonly page = createScope('page');
  private readonly scopes = new Map<Level, Scope>([['page', this.page]]);
  private listeners: { readonly event: Event; readonly fn: () => void }[] = [];

  /** A host at `tier`; fit() plans on `budget` when one is given. */
  constructor(
    o: { readonly tier?: Tier; readonly budget?: MemoryBudget } = {},
  ) {
    this.tier = signal<Tier>(o.tier ?? 0);
    this.governor = createGovernor(o.tier ?? 0);
    this.budget = o.budget ?? null;
  }

  get state(): State {
    return this.current;
  }

  get quality(): Signal<Tier> {
    return this.tier;
  }

  /** A retry leaves the run alive and discards only the outgoing level. */
  retryLevel(): void {
    this.scope('level').dispose();
  }

  /** The live scope at `level`, started (with its parents) when there is none. */
  scope(level: Level): Scope {
    const known = this.scopes.get(level);
    if (known !== undefined && (level === 'page' || !known.disposed))
      return known;
    const parent = level === 'page' ? this.page : this.scope(PARENT[level]);
    const fresh = parent.child(level);
    this.scopes.set(level, fresh);
    return fresh;
  }

  /** What the live scope at `level` (default the page) owns; [] once it ended. */
  live(level: Level = 'page'): string[] {
    const known = this.scopes.get(level);
    return known === undefined || known.disposed ? [] : known.live();
  }

  /** Counts a frame, and a draw when ready and invalidated. */
  render(redraw = false): void {
    this.dirty ||= redraw;
    this.frames += 1;
    if (this.current !== 'ready' || !this.dirty) return;
    this.dirty = false;
    this.draws += 1;
  }

  invalidate(): void {
    this.dirty = true;
    this.emit('work');
  }

  /** The real governor's tier for this frame, never under the floor fit() set. */
  govern(ms: number, calm: boolean, presentationHz?: number | null): Tier {
    const governed = this.governor.frame(ms, calm, presentationHz);
    const next: Tier = governed > this.floor ? governed : this.floor;
    this.tier.set(next);
    return next;
  }

  /** Resume starts a fresh evidence window without extending a load hold. */
  loaded(ms: number, reason?: 'load' | 'resume'): void {
    this.governor.load(ms, reason);
  }

  /** Counts the call; resolves once ready, rejects otherwise. */
  warm(): Promise<void> {
    this.warms += 1;
    if (this.current !== 'ready')
      return Promise.reject(new Error(`the render host is ${this.current}`));
    return Promise.resolve();
  }

  resize(view: Pick<ViewportInfo, 'width' | 'height' | 'dpr'>): void {
    this.view = view;
    this.invalidate();
  }

  /** The budget's plan, with evicted groups forgotten and one tier down on dropTier. */
  fit(): BudgetPlan<string> {
    const plan = this.budget?.plan() ?? {
      evict: [],
      over: [],
      dropTier: false,
    };
    for (const group of plan.evict) this.uploads.evict(group);
    if (plan.dropTier) {
      this.floor = DOWN[this.tier.get()];
      this.tier.set(this.floor);
    }
    return plan;
  }

  /** The PNG signature once ready; rejects otherwise. */
  capture(): Promise<Uint8Array> {
    if (this.current !== 'ready')
      return Promise.reject(new Error(`the render host is ${this.current}`));
    return Promise.resolve(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));
  }

  on(event: Event, fn: () => void): () => void {
    const entry = { event, fn };
    this.listeners = [...this.listeners, entry];
    return () => {
      this.listeners = this.listeners.filter((other) => other !== entry);
    };
  }

  /** The context is lost: drawing stops and 'lost' is reported. */
  lose(): void {
    if (this.current !== 'ready') return;
    this.current = 'lost';
    this.emit('lost');
  }

  /** The lost context came back on the same canvas: 'restored'. */
  restore(): void {
    this.settle('restored');
  }

  /** A fresh canvas and renderer replaced the lost ones: 'recreated'. */
  recreate(): void {
    this.canvases += 1;
    this.settle('recreated');
  }

  /** The GPU is gone for the page: 'failed', with `why`. */
  fail(why: string): void {
    this.current = 'failed';
    this.failure = why;
    this.emit('failed');
  }

  dispose(): void {
    this.current = 'disposed';
    this.page.dispose();
    this.listeners = [];
  }

  private settle(event: 'restored' | 'recreated'): void {
    if (this.current !== 'lost') return;
    this.current = 'ready';
    this.invalidate();
    this.emit(event);
  }

  private emit(event: Event): void {
    for (const entry of this.listeners) if (entry.event === event) entry.fn();
  }
}
