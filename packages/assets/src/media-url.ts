/**
 * Media URLs at this build's versions. The build injects `__KILN_MEDIA__`
 * (tooling/vite/media-version.ts), mapping each public media path to the
 * path plus `?v=` and the first 12 hex digits of the file's SHA-256, so a
 * release changes the URLs of exactly the files whose bytes changed.
 */

declare const __KILN_MEDIA__: Readonly<Record<string, string>>;

/**
 * `path` (a public path such as `/audio/farm.mp3`) at this build's version.
 * Unchanged under the dev server and in node, where nothing is injected,
 * and for a path the table does not hold.
 */
export function mediaUrl(path: string): string {
  if (typeof __KILN_MEDIA__ === 'undefined') return path;
  if (!Object.hasOwn(__KILN_MEDIA__, path)) return path;
  return __KILN_MEDIA__[path] ?? path;
}
