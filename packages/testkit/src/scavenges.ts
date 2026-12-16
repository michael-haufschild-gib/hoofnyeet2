/**
 * Garbage-collection counts for allocation budgets: how many scavenges
 * (young-generation collections) a piece of work causes. Node only: it
 * reads the 'gc' performance entries Node publishes.
 */

/** Node's PerformanceEntry detail.kind for a scavenge (NODE_PERFORMANCE_GC_MINOR). */
const MINOR = 1;

/** The `detail.kind` of a Node 'gc' performance entry, or null. */
function gcKind(entry: PerformanceEntry): number | null {
  const detail: unknown = Reflect.get(entry, 'detail');
  const kind: unknown =
    typeof detail === 'object' && detail !== null
      ? Reflect.get(detail, 'kind')
      : null;
  return typeof kind === 'number' ? kind : null;
}

/**
 * Runs `work` synchronously and resolves to the number of scavenges that
 * started while it ran. Node delivers GC entries a turn of the event loop
 * after the collection, so this waits for them before counting. Warm the
 * work up first (JIT compilation allocates). Throws outside Node, where no
 * 'gc' entries exist.
 */
export async function scavenges(work: () => void): Promise<number> {
  if (!PerformanceObserver.supportedEntryTypes.includes('gc'))
    throw new Error(
      '[AGENT FIX]: scavenges() counts Node GC performance entries; run it under Node (a bench or a unit test), not in a browser.',
    );
  const seen: PerformanceEntry[] = [];
  const observer = new PerformanceObserver((list) => {
    seen.push(...list.getEntries());
  });
  observer.observe({ entryTypes: ['gc'] });
  try {
    await turn();
    const start = performance.now();
    work();
    const end = performance.now();
    await turn();
    await turn();
    seen.push(...observer.takeRecords());
    return seen.filter(
      (entry) =>
        gcKind(entry) === MINOR &&
        entry.startTime >= start &&
        entry.startTime <= end,
    ).length;
  } finally {
    observer.disconnect();
  }
}

/** Resolves after a turn of the event loop. */
function turn(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
