/**
 * The memory budget of design §3.4: what the render host and the audio
 * engine hold, metered in bytes per line against per-device caps, and what
 * to free when a line runs over.
 */

/** The two device classes Kiln budgets and tunes for. */
export type DeviceClass = 'mobile' | 'desktop';

/**
 * What the budget meters, in bytes: 'gpu' (textures, render targets and
 * texture pools), 'imageCopies' (the CPU copy of each texture, kept for
 * restoring a lost context: encoded bytes on mobile, ImageBitmaps on
 * desktop), 'audio' (decoded sample buffers) and 'encodedAudio' (encoded
 * audio bytes kept to decode again).
 */
export type BudgetLine = 'gpu' | 'imageCopies' | 'audio' | 'encodedAudio';

/** The bytes each line may hold. */
export type BudgetCaps = Readonly<Record<BudgetLine, number>>;

/** Every line, in the order plans list them. */
const LINES: readonly BudgetLine[] = Object.freeze([
  'gpu',
  'imageCopies',
  'audio',
  'encodedAudio',
]);

/** One MB, as the budgets count it: 2^20 bytes. */
const MB = 1024 * 1024;

/**
 * The caps of design §3.4. Mobile: GPU 160 MB, encoded image copies 32,
 * decoded audio 48, encoded audio 8. Desktop: GPU 384, bitmap copies as
 * much as the resident textures (so 384), decoded audio 128, encoded audio
 * 16.
 */
export const DEVICE_BUDGETS: Readonly<Record<DeviceClass, BudgetCaps>> =
  Object.freeze({
    mobile: Object.freeze({
      gpu: 160 * MB,
      imageCopies: 32 * MB,
      audio: 48 * MB,
      encodedAudio: 8 * MB,
    }),
    desktop: Object.freeze({
      gpu: 384 * MB,
      imageCopies: 384 * MB,
      audio: 128 * MB,
      encodedAudio: 16 * MB,
    }),
  });

/** What to free so every line fits its cap, as MemoryBudget.plan finds it. */
export interface BudgetPlan<G extends string> {
  /**
   * Idle level groups to evict, least recently used first. Evicting a group
   * frees all it holds on every line: a texture goes with its copy.
   */
  readonly evict: readonly G[];
  /** Lines still over their cap once `evict` is freed, in BudgetLine order. */
  readonly over: readonly BudgetLine[];
  /**
   * True when 'gpu' or 'imageCopies' is among `over`: the render host drops a
   * tier next. Audio lines over their cap are the audio engine's to free.
   */
  readonly dropTier: boolean;
}

/**
 * Bytes held per asset group (`G`, the catalog's group names), against caps.
 * A group named by use() is a level group; one never named is kept for the
 * page, game or run and never evicted. A level group the latest use() left
 * out is idle, and only idle level groups are evicted.
 */
export interface MemoryBudget<G extends string = string> {
  readonly caps: BudgetCaps;
  /** Records that `group` holds `bytes` on `line` now (0 when it holds none), replacing what it held there. */
  hold(group: G, line: BudgetLine, bytes: number): void;
  /** Forgets `group` on every line, once it is unloaded or evicted. */
  release(group: G): void;
  /**
   * Names the groups the current level uses, at `stamp` (a count that never
   * goes back, such as the level number or the frame). Every other level
   * group is idle from now, last used at the stamp of the latest use() that
   * named it.
   */
  use(groups: readonly G[], stamp: number): void;
  /** Bytes held on `line`, all groups together. */
  used(line: BudgetLine): number;
  /**
   * What to free, in order: idle level groups, least recently used first
   * (name order on a tie), each only while a line it holds bytes on is over;
   * then, if a render line is still over, a tier drop. Nothing when every
   * line fits.
   */
  plan(): BudgetPlan<G>;
}

/** What one group holds, and when a level last used it. */
interface Holding {
  readonly bytes: Record<BudgetLine, number>;
  /** The stamp of the latest use() naming the group; LONG_AGO for a kept group. */
  lastUse: number;
}

const LONG_AGO = -Number.MAX_VALUE;

/** Throws unless `bytes` is a whole number of bytes, 0 or more. */
function checkBytes(what: string, bytes: number): void {
  if (!Number.isSafeInteger(bytes) || bytes < 0)
    throw new RangeError(
      `[AGENT FIX]: ${what} is ${bytes}; byte counts are whole numbers, 0 or more.`,
    );
}

/** Lines whose `held` total passes its cap. */
function overLines(
  held: Readonly<Record<BudgetLine, number>>,
  caps: BudgetCaps,
): BudgetLine[] {
  return LINES.filter((line) => held[line] > caps[line]);
}

/** Orders two groups least recently used first, by name on a tie. */
function leastRecentFirst(
  [a, left]: readonly [string, Holding],
  [b, right]: readonly [string, Holding],
): number {
  if (left.lastUse !== right.lastUse) return left.lastUse - right.lastUse;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** The metering behind createBudget. */
class Ledger<G extends string> implements MemoryBudget<G> {
  readonly caps: BudgetCaps;
  private readonly groups = new Map<G, Holding>();
  private current: readonly G[] = [];
  private stamp = LONG_AGO;

  constructor(caps: BudgetCaps) {
    for (const line of LINES) checkBytes(`the ${line} cap`, caps[line]);
    this.caps = Object.freeze({ ...caps });
  }

  hold(group: G, line: BudgetLine, bytes: number): void {
    checkBytes(`what ${group} holds on ${line}`, bytes);
    this.holding(group).bytes[line] = bytes;
  }

  release(group: G): void {
    this.groups.delete(group);
  }

  use(groups: readonly G[], stamp: number): void {
    if (!Number.isFinite(stamp) || stamp < this.stamp)
      throw new RangeError(
        `[AGENT FIX]: MemoryBudget.use stamp ${stamp} comes before ${this.stamp}; stamps only grow, so least recently used stays well defined.`,
      );
    this.stamp = stamp;
    this.current = Object.freeze([...groups]);
    for (const group of groups) this.holding(group).lastUse = stamp;
  }

  used(line: BudgetLine): number {
    let total = 0;
    for (const { bytes } of this.groups.values()) total += bytes[line];
    return total;
  }

  plan(): BudgetPlan<G> {
    const held = { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 };
    for (const line of LINES) held[line] = this.used(line);
    const evict: G[] = [];
    for (const [group, { bytes }] of this.idleOldestFirst()) {
      const over = overLines(held, this.caps);
      if (!over.some((line) => bytes[line] > 0)) continue;
      evict.push(group);
      for (const line of LINES) held[line] -= bytes[line];
    }
    const over = overLines(held, this.caps);
    return Object.freeze({
      evict: Object.freeze(evict),
      over: Object.freeze(over),
      dropTier: over.includes('gpu') || over.includes('imageCopies'),
    });
  }

  /** The group's holding, created empty (and kept) on first mention. */
  private holding(group: G): Holding {
    const known = this.groups.get(group);
    if (known !== undefined) return known;
    const fresh: Holding = {
      bytes: { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 },
      lastUse: LONG_AGO,
    };
    this.groups.set(group, fresh);
    return fresh;
  }

  /** Idle level groups, least recently used first, name order on a tie. */
  private idleOldestFirst(): [G, Holding][] {
    return [...this.groups]
      .filter(
        ([group, { lastUse }]) =>
          lastUse !== LONG_AGO && !this.current.includes(group),
      )
      .sort(leastRecentFirst);
  }
}

/**
 * A budget metering against `caps` (DEVICE_BUDGETS.mobile or .desktop).
 * It frees nothing itself: the render host and audio engine own the bytes,
 * ask plan() after each load and free what it lists, then release() those
 * groups. Throws an [AGENT FIX] RangeError for a cap or byte count that is
 * not a whole number of bytes, 0 or more.
 */
export function createBudget<G extends string = string>(
  caps: BudgetCaps,
): MemoryBudget<G> {
  return new Ledger<G>(caps);
}
