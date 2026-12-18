/**
 * Loading a level: its groups fetched by the loader, its sounds decoded,
 * its pictures uploaded and the passes warmed, under the loader, so play
 * never waits; then the budget fitted to the groups in use.
 */

import type { AssetLoader, Catalog, LoadReport } from '@kiln/assets';
import type { AudioEngine, EngineContext } from '@kiln/audio';
import { err, type MemoryBudget, ok, type Result } from '@kiln/core';
import type { HostRender } from './game.ts';
import type { FailKind } from './status.ts';

/** What loading uses: the game's catalog and the page's devices. */
export interface LoadDevices {
  readonly catalog: Catalog;
  readonly loader: AssetLoader;
  readonly render: HostRender;
  readonly audio: AudioEngine<EngineContext>;
  readonly budget: MemoryBudget;
}

/** Why a level did not load. */
export interface LoadFailed {
  readonly error: FailKind;
  readonly detail: string;
}

/** An error or rejection reason as one line. */
export function messageOf(reason: unknown): string {
  return reason instanceof Error
    ? `${reason.name}: ${reason.message}`
    : String(reason);
}

/** What a report that did not load says, for logs. */
function failureOf(report: LoadReport): string {
  const failed = report.failed.map((f) => `${f.id} (${f.reason} ${f.status})`);
  return `group ${report.group} ${report.outcome}${failed.length > 0 ? ': ' + failed.join(', ') : ''}`;
}

/**
 * The loader owner of each group a run holds: one per group, so evicting a
 * group releases its entries alone.
 */
export class Holds {
  private readonly owners = new Map<string, object>();

  /** The owner `group` loads for. */
  of(group: string): object {
    const known = this.owners.get(group);
    if (known !== undefined) return known;
    const owner = { group };
    this.owners.set(group, owner);
    return owner;
  }

  /** Frees `group`'s entries, decoded sounds and budget lines. */
  release(group: string, d: LoadDevices): void {
    const owner = this.owners.get(group);
    if (owner !== undefined) d.loader.release(owner);
    this.owners.delete(group);
    d.audio.sounds.release(group);
    d.budget.release(group);
  }

  /** Frees every group. */
  releaseAll(d: LoadDevices): void {
    for (const group of this.owners.keys()) this.release(group, d);
  }
}

/** Decodes the sounds of `group` once the loader holds them; none without an audio context. */
async function decodeGroup(
  group: string,
  d: LoadDevices,
): Promise<Result<void, LoadFailed>> {
  if (d.audio.device.state === 'closed') return ok(undefined);
  for (const id of d.catalog.groups[group] ?? []) {
    const bytes =
      d.catalog.entries[id]?.kind === 'audio' ? d.loader.encoded(id) : null;
    if (bytes === null) continue;
    const decoded = await d.audio.sounds.decode(id, bytes, {
      group,
      use: 'effect',
    });
    if (!decoded.ok) return err({ error: 'audio', detail: decoded.error });
  }
  return ok(undefined);
}

/** Uploads `group`'s pictures under the loader. */
async function uploadGroup(
  group: string,
  d: LoadDevices,
): Promise<Result<void, LoadFailed>> {
  try {
    await d.render.uploads.group(group, { loader: true });
    return ok(undefined);
  } catch (reason) {
    return err({
      error: 'gpu',
      detail: `upload of ${group}: ${messageOf(reason)}`,
    });
  }
}

/** Fetches, decodes and uploads one group; `progress` hears the share of its entries settled. */
async function loadGroup(
  group: string,
  d: LoadDevices,
  o: {
    readonly owner: object;
    readonly signal: AbortSignal;
    progress(share: number): void;
  },
): Promise<Result<void, LoadFailed>> {
  const report = await d.loader.load(group, {
    owner: o.owner,
    signal: o.signal,
    progress: (settled, of) => o.progress(of === 0 ? 1 : settled / of),
  });
  if (report.outcome !== 'loaded')
    return err({ error: 'asset', detail: failureOf(report) });
  const decoded = await decodeGroup(group, d);
  return decoded.ok ? uploadGroup(group, d) : decoded;
}

/** Compiles the passes under the loader. */
async function warm(d: LoadDevices): Promise<Result<void, LoadFailed>> {
  try {
    await d.render.warm();
    return ok(undefined);
  } catch (reason) {
    return err({ error: 'gpu', detail: `warm: ${messageOf(reason)}` });
  }
}

/** Names `groups` the level's at `stamp` and frees every group the budget evicts. */
function fit(
  groups: readonly string[],
  stamp: number,
  d: LoadDevices,
  holds: Holds,
): void {
  d.budget.use(groups, stamp);
  for (const group of d.render.fit().evict) holds.release(group, d);
}

/**
 * Loads a level's `groups` in order for `holds`, then warms the passes
 * and fits the budget, the groups named at `stamp`. `progress` hears the
 * share done, 0 to 1. Resolves the first failure; never rejects.
 */
export async function loadLevel(
  groups: readonly string[],
  d: LoadDevices,
  holds: Holds,
  o: {
    readonly signal: AbortSignal;
    readonly stamp: number;
    progress(share: number): void;
  },
): Promise<Result<void, LoadFailed>> {
  for (const [index, group] of groups.entries()) {
    const loaded = await loadGroup(group, d, {
      owner: holds.of(group),
      signal: o.signal,
      progress: (share) => o.progress((index + share) / groups.length),
    });
    if (!loaded.ok) return loaded;
  }
  const warmed = await warm(d);
  if (warmed.ok) fit(groups, o.stamp, d, holds);
  return warmed;
}
