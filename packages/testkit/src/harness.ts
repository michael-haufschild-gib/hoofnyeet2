/**
 * The contract between the e2e harness (tooling/e2e/harness.ts) and a
 * package's browser fixtures, packages/<p>/tests/browser/fixtures/<name>.ts.
 */

/**
 * What a mounted fixture offers its spec: functions the spec calls by name
 * through the harness, with JSON arguments, resolving to JSON results.
 */
export type FixtureHandle = Readonly<
  Record<string, (...args: never[]) => unknown>
>;

/**
 * A fixture module's default export: draws into `root` (the page's only
 * element) and returns its handle. The harness opens it at
 * /tooling/e2e/harness.html?fixture=<p>/<name> in the e2e build.
 */
export type FixtureMount = (
  root: HTMLElement,
) => FixtureHandle | Promise<FixtureHandle>;
