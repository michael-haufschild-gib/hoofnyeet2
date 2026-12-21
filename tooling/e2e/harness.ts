/**
 * The e2e harness page, tooling/e2e/harness.html, which only the e2e build
 * holds (tooling/e2e/vite.config.ts builds it beside the game). It mounts one package fixture,
 * packages/<p>/tests/browser/fixtures/<name>.ts, named in the URL:
 * /tooling/e2e/harness.html?fixture=<p>/<name>. The fixture's default
 * export (@kiln/testkit#FixtureMount) draws into #kiln-fixture and returns
 * its handle. The page publishes window.__kilnHarness: `state` 'loading',
 * then 'ready' or 'failed' (with `error`), `fixtures` (every one it can
 * mount) and `call(name, args)`, which calls the handle's function `name`.
 * A failure is also reported as a page error.
 */

const modules = import.meta.glob<{ default: unknown }>(
  '../../packages/*/tests/browser/fixtures/*.ts',
);
const PATH =
  /^\.\.\/\.\.\/packages\/([^/]+)\/tests\/browser\/fixtures\/([^/]+)\.ts$/;

type Loader = (typeof modules)[string];

const byName = new Map(
  Object.entries(modules).flatMap(([path, load]): [string, Loader][] => {
    const match = PATH.exec(path);
    return match === null ? [] : [[`${match[1]}/${match[2]}`, load]];
  }),
);

/** What the page publishes as window.__kilnHarness. */
interface Harness {
  state: 'loading' | 'ready' | 'failed';
  error: string | null;
  readonly fixtures: readonly string[];
  call(name: string, args: readonly unknown[]): Promise<unknown>;
}

const harness: Harness = {
  state: 'loading',
  error: null,
  fixtures: [...byName.keys()].sort(),
  call: (name, args) =>
    Promise.reject(
      new Error(
        `no fixture is mounted to call ${name}(${args.length} arguments)`,
      ),
    ),
};
Reflect.set(window, '__kilnHarness', harness);

function settle(state: 'ready' | 'failed', error: string | null): void {
  harness.state = state;
  harness.error = error;
  document.documentElement.dataset['harness'] = state;
}

function caller(handle: object) {
  return async (name: string, args: readonly unknown[]): Promise<unknown> => {
    const fn: unknown = Reflect.get(handle, name);
    if (typeof fn !== 'function')
      throw new Error(
        `the fixture's handle has no ${name}(); it offers ${Object.keys(handle).join(', ')}`,
      );
    return await Reflect.apply(fn, handle, args);
  };
}

async function mount(): Promise<void> {
  const wanted = new URLSearchParams(location.search).get('fixture') ?? '';
  const load = byName.get(wanted);
  if (load === undefined)
    throw new Error(
      `no fixture "${wanted}"; the harness knows ${harness.fixtures.join(', ') || 'none'}`,
    );
  const root = document.getElementById('kiln-fixture');
  if (root === null)
    throw new Error('tooling/e2e/harness.html lost its #kiln-fixture element');
  const { default: mountFixture } = await load();
  if (typeof mountFixture !== 'function')
    throw new Error(
      `fixture "${wanted}" must default-export its mount function (@kiln/testkit#FixtureMount)`,
    );
  const handle: unknown = await Reflect.apply(mountFixture, undefined, [root]);
  if (typeof handle !== 'object' || handle === null)
    throw new Error(
      `fixture "${wanted}" mounted but returned no handle object`,
    );
  harness.call = caller(handle);
  settle('ready', null);
}

mount().catch((error: unknown) => {
  settle('failed', error instanceof Error ? error.message : String(error));
  // WebKit truncates long unhandled rejections before the last fixture name.
  reportError(error);
});
