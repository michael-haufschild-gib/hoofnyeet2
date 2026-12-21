import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, resolve, sep } from 'node:path';
import {
  parseSync,
  Visitor,
  type ESTree,
  type Plugin,
  type RenderBuiltAssetUrl,
  type UserConfig,
} from 'vite';

/** A public path, such as `/arcade/wordmark-816.webp`, mapped to the URL a build requests. */
export type MediaVersions = Readonly<Record<string, string>>;

/** The public folders of files the game requests while it runs. */
const MEDIA_PATH = /^\/(?:art|arcade|audio|fonts)\//;

/** A media path inside an attribute's source text, as in `"/art/`, `url(/art/` or `, /art/`. */
const MEDIA_REFERENCE = /[\s"'`(,=]\/(?:art|arcade|audio|fonts)\//;

/** DOM elements that fetch a URL named by an attribute, so a spread can hide one. */
const FETCHING_ELEMENT =
  /^(?:audio|embed|iframe|image|img|input|object|source|track|use|video)$/;

/** The one module that holds the table; see lookupModule. */
const LOOKUP = 'virtual:media-version';
const LOOKUP_ID = '\0' + LOOKUP;
const LOOKUP_NAME = '__mediaUrl';
const LOOKUP_CALL = LOOKUP_NAME + '(';

/** Base64 digits of source-map VLQ. */
const BASE64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The DOM attributes that hold a URL, or a list of them. */
type UrlAttribute = 'src' | 'srcSet';

/** `code.slice(start, end)` becomes `text`. */
interface Edit {
  start: number;
  end: number;
  text: string;
}

/** Generated column, original line and original column of a source-map segment. */
type Segment = [number, number, number];

/** The first 12 hex digits of the file's SHA-256. */
function contentVersion(file: string) {
  const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
  return hash.slice(0, 12);
}

/**
 * Every file under `publicDir`/{art,arcade,audio,fonts}, keyed by the path a
 * page requests and mapped to that path plus `?v=` and its content version.
 * A release changes the URLs of exactly the files whose bytes changed, so the
 * rest stay cached. Sorted, so the build output does not depend on the disk.
 */
export function mediaVersions(publicDir: string): MediaVersions {
  const paths = readdirSync(publicDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(publicDir, join(entry.parentPath, entry.name)))
    .map((local) => '/' + local.split(sep).join('/'))
    .filter((path) => MEDIA_PATH.test(path))
    .sort();
  return Object.fromEntries(
    paths.map((path) => [
      path,
      path + '?v=' + contentVersion(join(publicDir, path)),
    ]),
  );
}

/** A string literal, or a template with no holes; undefined when computed. */
function literalText(node: ESTree.JSXExpression | ESTree.JSXAttributeValue) {
  if (node.type === 'Literal')
    return typeof node.value === 'string' ? node.value : undefined;
  if (node.type !== 'TemplateLiteral' || node.expressions.length > 0)
    return undefined;
  return node.quasis[0]?.value.cooked ?? undefined;
}

/** `url` at its version. A media path with no file behind it fails the build. */
function versionUrl(url: string, versions: MediaVersions, id: string) {
  if (!MEDIA_PATH.test(url)) return url;
  const versioned = versions[url];
  if (versioned !== undefined) return versioned;
  throw new Error(
    `[AGENT FIX]: ${id}: ${url} is not a file in public/. Fix the path or add the file.`,
  );
}

/** A literal `src`, or each candidate of a literal `srcSet`, at its version. */
function versionLiteral(
  text: string,
  name: UrlAttribute,
  versions: MediaVersions,
  id: string,
) {
  if (name === 'src') return versionUrl(text, versions, id);
  return text
    .split(',')
    .map((candidate) =>
      candidate.trim().replace(/^\S+/, (url) => versionUrl(url, versions, id)),
    )
    .join(', ');
}

/** The value of a `src` or `srcSet` attribute, with the attribute's name. */
function urlAttribute(attribute: ESTree.JSXAttribute) {
  const { name, value } = attribute;
  if (value === null || name.type !== 'JSXIdentifier') return undefined;
  const url: UrlAttribute | undefined =
    name.name === 'src' || name.name === 'srcSet' ? name.name : undefined;
  return url && { name: url, value };
}

/** Wraps a computed `src` in the lookup, which versions it at render time. */
function lookupEdits(
  node: ESTree.JSXExpression | ESTree.JSXAttributeValue,
  name: UrlAttribute,
  id: string,
): Edit[] {
  const type = node.type;
  if (
    type === 'JSXEmptyExpression' ||
    type === 'JSXElement' ||
    type === 'JSXFragment'
  )
    return [];
  if (name === 'srcSet')
    throw new Error(
      `[AGENT FIX]: ${id} builds srcSet at runtime. Write it as a string literal, so the build can version each candidate.`,
    );
  return [
    { start: node.start, end: node.start, text: LOOKUP_CALL },
    { start: node.end, end: node.end, text: ')' },
  ];
}

/**
 * Fails the build where a DOM element would request media the build cannot
 * see: a spread on an element that fetches, or a media path in any attribute
 * but `src` and `srcSet` (`style` url(), `poster`, `href`).
 */
function refuseHiddenMedia(
  tag: string,
  attribute: ESTree.JSXAttributeItem,
  code: string,
  id: string,
) {
  if (attribute.type === 'JSXSpreadAttribute') {
    if (!FETCHING_ELEMENT.test(tag)) return;
    throw new Error(
      `[AGENT FIX]: ${id}: <${tag} {...}> can hide a media URL the build cannot version. Write src and srcSet out as attributes.`,
    );
  }
  if (attribute.value === null) return;
  const text = code.slice(attribute.value.start, attribute.value.end);
  if (!MEDIA_REFERENCE.test(text)) return;
  const name = code.slice(attribute.name.start, attribute.name.end);
  throw new Error(
    `[AGENT FIX]: ${id}: <${tag} ${name}> holds a media path the build cannot version. Put the URL in src or srcSet, or in a CSS file.`,
  );
}

/** The edits that version one attribute of a DOM element. */
function attributeEdits(
  tag: string,
  attribute: ESTree.JSXAttributeItem,
  code: string,
  versions: MediaVersions,
  id: string,
): Edit[] {
  const found =
    attribute.type === 'JSXAttribute' ? urlAttribute(attribute) : undefined;
  if (!found) {
    refuseHiddenMedia(tag, attribute, code, id);
    return [];
  }
  const { name, value } = found;
  const node =
    value.type === 'JSXExpressionContainer' ? value.expression : value;
  const text = literalText(node);
  if (text === undefined) return lookupEdits(node, name, id);
  const versioned = versionLiteral(text, name, versions, id);
  if (versioned === text) return [];
  const literal = '{' + JSON.stringify(versioned) + '}';
  return [{ start: value.start, end: value.end, text: literal }];
}

/** One signed number as source-map VLQ. */
function vlq(value: number) {
  let rest = value < 0 ? (-value << 1) | 1 : value << 1;
  let out = '';
  do {
    const digit = rest & 31;
    rest >>>= 5;
    out += BASE64.charAt(rest > 0 ? digit | 32 : digit);
  } while (rest > 0);
  return out;
}

/**
 * Writes source-map mappings in generated order, from offsets into the
 * original code.
 */
class Mappings {
  private readonly starts: number[];
  private readonly lines: string[] = [];
  private segments: string[] = [];
  private last: Segment = [0, 0, 0];
  private line = 0;
  /** The generated column the next mark lands on. */
  column = 0;

  constructor(code: string) {
    this.starts = [0, ...[...code.matchAll(/\n/g)].map((nl) => nl.index + 1)];
  }

  /** A segment from the generated column to original `offset`, which only grows. */
  mark(offset: number) {
    while ((this.starts[this.line + 1] ?? Infinity) <= offset) this.line += 1;
    const start = this.starts[this.line] ?? 0;
    const next: Segment = [this.column, this.line, offset - start];
    const [column, line, original] = next.map((value, index) =>
      vlq(value - (this.last[index] ?? 0)),
    );
    this.segments.push(column + 'A' + line + original);
    this.last = next;
  }

  /** Ends the generated line. */
  newline() {
    this.lines.push(this.segments.join(','));
    this.segments = [];
    this.column = 0;
    this.last[0] = 0;
  }

  /** All lines so far, the open one included. */
  toString() {
    return [...this.lines, this.segments.join(',')].join(';');
  }
}

/** Copies original `code.slice(from, to)` into `map`, marking each line it starts. */
function copyOriginal(map: Mappings, code: string, from: number, to: number) {
  if (from === to) return;
  map.mark(from);
  let start = from;
  for (let nl = code.indexOf('\n', from); nl >= 0 && nl < to;) {
    map.newline();
    start = nl + 1;
    if (start < to) map.mark(start);
    nl = code.indexOf('\n', start);
  }
  map.column += to - start;
}

/**
 * The source map of `code` after `edits` (ascending, disjoint). A segment
 * marks each edit, each run of original text and every original line start:
 * the detail magic-string gives without `hires`.
 */
function sourceMap(code: string, edits: readonly Edit[], id: string) {
  const map = new Mappings(code);
  let at = 0;
  for (const edit of edits) {
    copyOriginal(map, code, at, edit.start);
    map.mark(edit.start);
    map.column += edit.text.length;
    at = edit.end;
  }
  copyOriginal(map, code, at, code.length);
  return { version: 3, sources: [id], names: [], mappings: String(map) };
}

/**
 * Versions the `src` and `srcSet` of every DOM element in one JSX module,
 * with a source map. Literal media paths get their version here; a computed
 * `src` is wrapped in the lookup. Undefined when nothing changes. The lookup
 * import goes last, so every original line keeps its number.
 */
export function versionJsx(code: string, id: string, versions: MediaVersions) {
  const parsed = parseSync(id, code);
  if (parsed.errors.length > 0) return undefined;
  const edits: Edit[] = [];
  new Visitor({
    JSXOpeningElement(element) {
      if (element.name.type !== 'JSXIdentifier') return;
      const tag = element.name.name;
      if (!/^[a-z]/.test(tag)) return;
      for (const attribute of element.attributes)
        edits.push(...attributeEdits(tag, attribute, code, versions, id));
    },
  }).visit(parsed.program);
  if (edits.length === 0) return undefined;
  edits.sort((a, b) => a.start - b.start);
  let out = '';
  let at = 0;
  for (const edit of edits) {
    out += code.slice(at, edit.start) + edit.text;
    at = edit.end;
  }
  out += code.slice(at);
  if (edits.some((edit) => edit.text === LOOKUP_CALL))
    out += `\nimport { mediaUrl as ${LOOKUP_NAME} } from '${LOOKUP}';\n`;
  return { code: out, map: sourceMap(code, edits, id) };
}

/** The lookup's source: the table, and the render-time versioning of a computed `src`. */
function lookupModule(versions: MediaVersions, mounted: boolean) {
  // The loader keys MediaPath by a leading slash. Resolve the mount once for
  // previews, grouped loads and computed JSX without changing catalog keys.
  const prefix = mounted
    ? [
        "const base = new URL('.', document.baseURI).pathname.slice(0, -1);",
        'for (const path of Object.keys(versions)) versions[path] = base + versions[path];',
      ]
    : [];
  return [
    `export const versions = ${JSON.stringify(versions)};`,
    ...prefix,
    '/** A public media path at its version; any other URL unchanged. */',
    'export function mediaUrl(path) {',
    '  return Object.hasOwn(versions, path) ? versions[path] : path;',
    '}',
    '',
  ].join('\n');
}

function cssDirectory(config: UserConfig) {
  if (config.base !== './') return undefined;
  const output = config.build?.rolldownOptions?.output;
  const names = (Array.isArray(output) ? output[0] : output)?.assetFileNames;
  return typeof names === 'string'
    ? posix.dirname(names)
    : (config.build?.assetsDir ?? 'assets');
}

function builtMedia(
  markup: MediaVersions,
  folder?: string,
): RenderBuiltAssetUrl {
  return (file, { type, hostType, hostId }) => {
    if (type !== 'public') return undefined;
    const url = markup['/' + file];
    if (!url || folder === undefined || hostType !== 'css') return url;
    // Vite supplies the CSS asset name without the output directory.
    return posix.relative(posix.join(folder, posix.dirname(hostId)), url);
  };
}

/**
 * Build only: every request for public media carries its version (see
 * mediaVersions). The table ships once, in `virtual:media-version`: the
 * global `__KILN_MEDIA__` that `mediaUrl` reads for runtime
 * fetches is injected as an import of it, and versionJsx wraps a computed DOM
 * `src` in its lookup. renderBuiltUrl versions Vite's public URLs in CSS and
 * HTML. The dev server serves plain paths.
 */
export function versionMedia() {
  let versions: MediaVersions = {};
  let markup: MediaVersions = {};
  let mounted = false;
  return {
    name: 'version-media',
    apply: 'build',
    enforce: 'pre',
    config: (config: UserConfig) => {
      const publicDir =
        typeof config.publicDir === 'string' ? config.publicDir : 'public';
      versions = mediaVersions(resolve(config.root ?? '.', publicDir));
      mounted = config.base === './';
      markup = mounted
        ? Object.fromEntries(
            Object.entries(versions).map(([path, url]) => [path, '.' + url]),
          )
        : versions;
      return {
        build: {
          rolldownOptions: {
            transform: {
              inject: { __KILN_MEDIA__: [LOOKUP, 'versions'] },
            },
          },
        },
        experimental: {
          renderBuiltUrl: builtMedia(markup, cssDirectory(config)),
        },
      } satisfies UserConfig;
    },
    resolveId: (source: string) => (source === LOOKUP ? LOOKUP_ID : undefined),
    load: (id: string) =>
      id === LOOKUP_ID ? lookupModule(versions, mounted) : undefined,
    transform: {
      filter: {
        id: { include: /\.[jt]sx$/, exclude: /[\\/]node_modules[\\/]/ },
      },
      handler: (code: string, id: string) => versionJsx(code, id, markup),
    },
  } satisfies Plugin;
}
