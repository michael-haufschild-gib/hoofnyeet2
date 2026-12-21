import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { SourceMap } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build, parseSync, Visitor, type ESTree } from 'vite';
import {
  mediaVersions,
  versionJsx,
  versionMedia,
  type MediaVersions,
} from '../tooling/vite/media-version';

/** A media URL after `url(`, a quote or `=` in built CSS or HTML. */
const MEDIA_URL =
  /(?<=[("'=\s])\/(?:art|arcade|audio|fonts)\/[^"')\s?]+(?:\?v=[0-9a-f]+)?/g;

/** A media URL in a CSS `url()` that built JS carries, such as an inline style. */
const SCRIPT_STYLE_URL =
  /url\(\s*\\?["'`]?(\/(?:art|arcade|audio|fonts)\/[^"'`\\)\s]+)/g;

const MEDIA_PATH = /^\/(?:art|arcade|audio|fonts)\//;

/** What a request for public/`path` must be: `?v=` and 12 hex digits of its SHA-256. */
function versioned(path: string, dir = 'public') {
  const hash = createHash('sha256').update(readFileSync(join(dir, path)));
  return path + '?v=' + hash.digest('hex').slice(0, 12);
}

/** Every file in public/{art,arcade,audio,fonts} mapped to its versioned URL, hashed here. */
function expectedTable() {
  const files = ['art', 'arcade', 'audio', 'fonts'].flatMap((folder) =>
    readdirSync(join('public', folder), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        join(entry.parentPath, entry.name).slice('public'.length),
      ),
  );
  return Object.fromEntries(
    files.sort().map((path) => [path, versioned(path)]),
  );
}

/** True when every media URL in a `src` or `srcSet` string carries its version. */
function versionedCandidates(text: string) {
  return text.split(',').every((candidate) => {
    const url = candidate.trim().split(/\s/)[0] ?? '';
    const path = url.split('?')[0] ?? '';
    return !MEDIA_PATH.test(path) || url === versioned(path);
  });
}

/** A string literal or a template with no holes in built code. */
function textOf(node: ESTree.Expression | ESTree.PropertyKey) {
  if (node.type === 'Literal' && typeof node.value === 'string')
    return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0)
    return node.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

/** The object literal as a media table, when every key is a public media path and every value a string. */
function mediaTable(object: ESTree.ObjectExpression) {
  const entries = object.properties.map((prop) => {
    if (prop.type !== 'Property') return undefined;
    const key = textOf(prop.key);
    const value = textOf(prop.value);
    if (key === undefined || value === undefined || !MEDIA_PATH.test(key))
      return undefined;
    return [key, value];
  });
  if (entries.length === 0 || entries.includes(undefined)) return undefined;
  return Object.fromEntries(entries.filter((entry) => entry !== undefined));
}

/**
 * The `src` and `srcSet` values that built code hands React for DOM
 * elements, and every media table it holds.
 */
function scan(code: string) {
  const urls: ESTree.Expression[] = [];
  const tables: MediaVersions[] = [];
  new Visitor({
    CallExpression(call) {
      const [tag, props] = call.arguments;
      if (!tag || tag.type === 'SpreadElement') return;
      if (props?.type !== 'ObjectExpression') return;
      if (!/^[a-z]/.test(textOf(tag) ?? '')) return;
      for (const prop of props.properties) {
        if (prop.type !== 'Property' || prop.key.type !== 'Identifier')
          continue;
        if (/^src(?:Set)?$/.test(prop.key.name)) urls.push(prop.value);
      }
    },
    ObjectExpression(object) {
      const table = mediaTable(object);
      if (table) tables.push(table);
    },
  }).visit(parseSync('chunk.js', code).program);
  return { urls, tables };
}

void test('every file in public/{art,arcade,audio,fonts} maps to its own content hash, so a changed file never comes from a stale cache', () => {
  assert.deepEqual(mediaVersions('public'), expectedTable());
});

async function mediaBuild(root: string, base?: string) {
  const result = await build({
    root,
    base,
    configFile: false,
    logLevel: 'silent',
    plugins: [versionMedia()],
    oxc: { jsx: { runtime: 'classic', pragma: 'image' } },
    build: { assetsDir: 'packed/ui', write: false, modulePreload: false },
  });
  const files = [result]
    .flat()
    .flatMap((bundle) => ('output' in bundle ? bundle.output : []));
  const html = files.find((file) => file.fileName === 'index.html');
  const css = files.find((file) => file.fileName.endsWith('.css'));
  const js = files.find((file) => file.type === 'chunk' && file.isEntry);
  if (html?.type !== 'asset' || css?.type !== 'asset' || js?.type !== 'chunk')
    assert.fail('Expected a page, an extracted stylesheet and a built script');
  return { html: String(html.source), css, code: js.code };
}

void test('a deeply mounted Vite build keeps JSX, injected media, HTML and extracted CSS on the same hashes while default builds stay absolute', async (t) => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'kiln-media-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, 'public');
  const names = [
    '/art/a.webp',
    '/arcade/b.webp',
    '/fonts/c.woff2',
    '/audio/d.mp3',
  ];
  for (const name of names) {
    const path = join(dir, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, name);
  }
  await writeFile(
    join(root, 'index.html'),
    '<img src="/art/a.webp"><script type="module" src="/main.tsx"></script>',
  );
  await writeFile(
    join(root, 'main.css'),
    '@font-face{font-family:demo;src:url(/fonts/c.woff2)}body{background:url("/art/a.webp")}',
  );
  await writeFile(
    join(root, 'main.tsx'),
    [
      'import "./main.css";',
      'function image(tag, props) { return props; }',
      'const a = <img src="/art/a.webp" srcSet="/art/a.webp 1x, /arcade/b.webp 2x"/>;',
      'const b = <img src={globalThis.path}/>;',
      'globalThis.paths.push(a.src, a.srcSet, b.src, __KILN_MEDIA__[globalThis.path],',
      '  __KILN_MEDIA__["/fonts/c.woff2"], __KILN_MEDIA__["/audio/d.mp3"]);',
    ].join('\n'),
  );
  const [a, b, c, d] = names.map((name) => versioned(name, dir));
  for (const base of [undefined, '/', './']) {
    const { html, css, code } = await mediaBuild(root, base);
    const dot = base === './' ? '.' : '';
    assert.ok(html.includes('src="' + dot + a + '"'), html);
    const folder = 'https://local.invalid/host%20mount/deep/path/';
    for (const baseURI of [
      folder,
      folder + 'index.html?play=1#start',
      'fury://game/index.html',
    ]) {
      const paths: string[] = [];
      runInNewContext(code, {
        URL,
        document: { baseURI },
        path: names[0],
        paths,
      });
      const mount =
        dot && baseURI.startsWith(folder) ? '/host%20mount/deep/path' : '';
      assert.deepEqual(paths, [
        dot + a,
        dot + a + ' 1x, ' + dot + b + ' 2x',
        mount + a,
        mount + a,
        mount + c,
        mount + d,
      ]);
      const sheet = new URL(css.fileName, baseURI);
      const refs = [
        ...String(css.source).matchAll(/url\(["']?([^'")]+)["']?\)/g),
      ];
      const urls = refs.map(([, url]) => {
        return new URL(url ?? assert.fail('Missing CSS URL'), sheet).href;
      });
      const wanted = [a, c].map(
        (asset) => new URL(mount + asset, baseURI).href,
      );
      assert.deepEqual(urls.sort(), wanted.sort());
    }
  }
});

void test('the production build requests media only at its version: CSS and HTML URLs, url() in scripts, img src and srcSet, and one copy of the table that runtime fetches read', async () => {
  const result = await build({ logLevel: 'silent', build: { write: false } });
  const output = [result]
    .flat()
    .flatMap((bundle) => ('output' in bundle ? bundle.output : []));
  const chunks = output.flatMap((file) =>
    file.type === 'chunk' ? [file] : [],
  );
  const pages = output.flatMap((file) =>
    file.type === 'asset' && /\.(?:css|html)$/.test(file.fileName)
      ? [String(file.source)]
      : [],
  );
  const stale = (url: string) => url !== versioned(url.split('?')[0] ?? '');

  const styled = pages.flatMap((text) => [...text.matchAll(MEDIA_URL)]);
  assert.deepEqual(styled.map(([url]) => url).filter(stale), []);
  assert.ok(styled.length > 0, 'no media URL found in built CSS');
  const code = chunks.map((chunk) => chunk.code).join('\n');
  const scripted = [...code.matchAll(SCRIPT_STYLE_URL)];
  assert.deepEqual(scripted.map(([, url = '']) => url).filter(stale), []);

  const { urls, tables } = scan(code);
  const staleUrls = urls
    .filter((value) => {
      const text = textOf(value);
      if (text === undefined) return value.type !== 'CallExpression';
      return !versionedCandidates(text);
    })
    .map((value) => value.type + ' at ' + value.start);
  assert.deepEqual(staleUrls, []);
  assert.ok(urls.length > 0, 'no img src found in the built scripts');

  const unreplaced = chunks
    .filter((chunk) => /__HOOF_COURSE_MEDIA__|__KILN_MEDIA__/.test(chunk.code))
    .map((chunk) => chunk.fileName);
  assert.deepEqual(unreplaced, [], 'furyMediaPath would fetch plain paths');
  assert.equal(tables.length, 1, 'the media table should ship exactly once');
  assert.deepEqual(tables[0], expectedTable());
});

void test('the lookup that computed src and runtime fetches read maps each public media path to its version and leaves any other URL alone', async () => {
  const plugin = versionMedia();
  plugin.config({ root: '.' });
  const id = plugin.resolveId('virtual:media-version') ?? '';
  const source = plugin.load(id) ?? '';
  const lookup: { versions: MediaVersions; mediaUrl(path: string): string } =
    await import('data:text/javascript,' + encodeURIComponent(source));
  const expected = expectedTable();
  assert.deepEqual(lookup.versions, expected);
  const paths = Object.keys(expected);
  assert.deepEqual(
    Object.fromEntries(paths.map((path) => [path, lookup.mediaUrl(path)])),
    expected,
  );
  for (const url of ['https://example.com/a.webp', '/art/gone.webp', '?x'])
    assert.equal(lookup.mediaUrl(url), url);
});

void test('only the src and srcSet of DOM elements change: literals get their version, computed paths go through the lookup, and the source map points back at the original columns', () => {
  const versions = {
    '/art/a.webp': '/art/a.webp?v=1',
    '/art/b.webp': '/art/b.webp?v=2',
  };
  const source = [
    '<>',
    '<img src="/art/a.webp" srcSet="/art/a.webp 1x, /art/b.webp 2x" />',
    '<img src={`/art/${name}.webp`} alt="" />',
    '<Card src="/art/a.webp" />',
    '<img src="https://example.com/a.webp" />',
    '<a href="?classic">x</a>',
    '</>',
  ];
  const out = versionJsx(source.join('\n'), 'apps/web/src/a.tsx', versions);
  const generated = [
    '<>',
    '<img src={"/art/a.webp?v=1"} srcSet={"/art/a.webp?v=1 1x, /art/b.webp?v=2 2x"} />',
    '<img src={__mediaUrl(`/art/${name}.webp`)} alt="" />',
    '<Card src="/art/a.webp" />',
    '<img src="https://example.com/a.webp" />',
    '<a href="?classic">x</a>',
    '</>',
    "import { mediaUrl as __mediaUrl } from 'virtual:media-version';",
    '',
  ];
  assert.equal(out?.code, generated.join('\n'));

  const map = new SourceMap({
    file: 'a.js',
    sourceRoot: '',
    sourcesContent: [],
    ...(out?.map ?? { version: 3, sources: [], names: [], mappings: '' }),
  });
  const origin = (line: number, column: number) => {
    const entry = map.findEntry(line, column);
    if (!('originalLine' in entry)) return undefined;
    const shift = column - entry.generatedColumn;
    return [entry.originalLine, entry.originalColumn + shift];
  };
  const tokens: [number, string][] = [
    [1, 'srcSet='],
    [1, '/>'],
    [2, '`/art/'],
    [2, 'alt='],
    [3, '<Card'],
    [5, 'href='],
  ];
  for (const [line, token] of tokens) {
    const at = generated[line]?.indexOf(token) ?? -1;
    const from = source[line]?.indexOf(token) ?? -1;
    assert.deepEqual(origin(line, at), [line, from], token);
  }
});

void test('a media path the build cannot version fails it and names the module to fix: a missing file, a computed srcSet, a media URL outside src, or a spread on an element that fetches', () => {
  assert.throws(
    () => versionJsx('<img src="/art/gone.webp" />', 'apps/web/src/b.tsx', {}),
    /apps\/web\/src\/b\.tsx: \/art\/gone\.webp is not a file in public\//,
  );
  assert.throws(
    () => versionJsx('<img srcSet={sizes} />', 'apps/web/src/c.tsx', {}),
    /apps\/web\/src\/c\.tsx builds srcSet at runtime/,
  );
  assert.throws(
    () =>
      versionJsx('<video poster="/art/a.webp" />', 'apps/web/src/d.tsx', {}),
    /apps\/web\/src\/d\.tsx: <video poster> holds a media path/,
  );
  assert.throws(
    () =>
      versionJsx(
        "<div style={{ background: 'url(/art/a.webp)' }} />",
        'apps/web/src/e.tsx',
        {},
      ),
    /apps\/web\/src\/e\.tsx: <div style> holds a media path/,
  );
  assert.throws(
    () => versionJsx('<img {...picture} />', 'apps/web/src/f.tsx', {}),
    /apps\/web\/src\/f\.tsx: <img \{\.\.\.\}> can hide a media URL/,
  );
  assert.equal(
    versionJsx('<div {...rest} />', 'apps/web/src/g.tsx', {}),
    undefined,
  );
});
