import { LOAD_POLICY } from './fetch-entry.ts';

function received(url: string) {
  return performance
    .getEntriesByName(url, 'resource')
    .some(
      (entry) =>
        'decodedBodySize' in entry && Number(entry.decodedBodySize) > 0,
    );
}

function missingFiles() {
  const prefix = new URL('./assets/', document.location.href).href;
  const links = document.querySelectorAll<HTMLLinkElement>(
    'link[rel=modulepreload][as=script], link[rel=stylesheet]',
  );
  const missing = new Set<string>();
  for (const { href } of links) {
    if (
      href.startsWith(prefix) &&
      /^[\w.-]+-[\w-]{8}\.(?:js|css)$/.test(href.slice(prefix.length)) &&
      !received(href)
    )
      missing.add(href);
  }
  return [...missing];
}

/**
 * WebKit can carry a failed module preload across a page reload. A HEAD
 * for that exact URL clears the stale response without copying the script.
 * Called only on manual Reload. Stay on the old page if still offline.
 */
export async function refreshModulePreloads(): Promise<boolean> {
  const missing = missingFiles();
  if (!missing.length) return true;
  const signal = AbortSignal.timeout(2500);
  let reached = false;
  while (missing.length && !signal.aborted) {
    const results = await Promise.allSettled(
      missing
        .splice(0, LOAD_POLICY.parallel)
        .map((url) =>
          fetch(url, { method: 'HEAD', mode: 'same-origin', signal }),
        ),
    );
    // Even a 404 can mean a new release is waiting on the server.
    if (results.some((result) => result.status === 'fulfilled')) reached = true;
  }
  return reached;
}
