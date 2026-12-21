import { writeSummary } from '../../../tooling/portable/source.mjs';
import { compareText } from '../../../tooling/portable/source.mjs';
import assert from 'node:assert/strict';
import { join, dirname, relative } from 'node:path';
import {
  writeFileSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  lstatSync,
  mkdtempSync,
} from 'node:fs';
import { zstdDecompressSync } from 'node:zlib';
import { studioProject, STUDIO_SERVICES as services } from './project.ts';
import {
  home,
  app,
  tree,
  json,
  pretty,
  digest,
  rules,
  source,
} from './sources.mjs';
import { bind, cycles, pathInPlace } from './link.mjs';
import { compile } from './lower.mjs';
import { lua, validate } from './media/media.mjs';
import { linkShows } from './media/showbook.mjs';

const work = join(home, 'work');
const local = join(work, 'local');
const { files, report } = tree();
const { entries } = compile(files);
for (const item of entries) files.set(item.name + '.luau', item.text);
const portable = json(join(work, 'portable.json'));
const model = json(join(work, 'media.json'));
const library = json(join(work, 'media-meta.json'));
const health = json(join(work, 'health.json'));
const rig = json(join(work, 'rig.json'));
const choreography = json(join(work, 'shows.json'));
assert.equal(health.graph, report.graphDigest, 'stale pool bounds');
assert.equal(health.ticks, report.totals.ticks);
assert.equal(model.rules, rules, 'stale artwork manifest');
assert.equal(portable.graphDigest, report.graphDigest, 'stale native modules');
assert.equal(portable.rules, rules);
assert.deepEqual(
  [...files].map(([name, text]) => [name, digest(text)]),
  portable.files,
);
assert.equal(portable.modules.length, entries.length);
for (const [i, entry] of entries.entries()) {
  const module = portable.modules[i];
  assert.equal(digest(source(module.source)), module.digest, module.source);
  assert.equal(entry.name, module.name);
  assert.equal(entry.outputDigest, module.outputDigest);
  assert.deepEqual(entry.map, module.map);
  assert.deepEqual(entry.deps, module.deps);
}
validate(model);
const media = digest(pretty(model));
const project = mkdtempSync(join(work, 'place-r' + rules + '-'));
const scripts = [];
const inputs = new Map();
const edges = new Map();
const unshipped = [];
const read = (path) => readFileSync(path, 'utf8');
function list(dir) {
  const entries = readdirSync(dir, { recursive: true });
  return entries
    .filter((key) => {
      const s = lstatSync(join(dir, key));
      assert.ok(!s.isSymbolicLink(), key);
      if (s.isDirectory()) return false;
      assert.ok(s.isFile() && /^[\w./-]+\.luau$/.test(key), key);
      return true;
    })
    .sort(compareText);
}
function put(file, text, dep = [], offset = 0) {
  const dest = join(project, 'src', file);
  assert.ok(!text.includes(app) && !text.includes(home), 'embedded path');
  assert.ok(Buffer.byteLength(text) < 180000, 'source cap ' + file);
  if (!file.startsWith('ServerStorage/Art/')) {
    assert.doesNotMatch(
      text,
      /loadstring\s*\(|setfenv\s*\(|https?:\/\/|rbxassetid:|__kiln|__fury/,
    );
  }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, text, { flag: 'wx' });
  scripts.push({
    file,
    length: Buffer.byteLength(text),
    digest: digest(text),
    dep,
    offset,
  });
}
const cli = join(work, 'cli');
for (const name of list(cli)) {
  const actual = read(join(cli, name));
  const [top, dir, leaf] = name.split('/');
  if (top === 'Fury' && dir === 'shared' && files.has(leaf))
    assert.equal(digest(actual), digest(files.get(leaf)), name);
  else {
    const encoded = pathInPlace(name.slice(0, -5)).join('/') + '.luau';
    assert.equal(
      actual,
      read(join(app, 'src', encoded)),
      'untracked native source ' + name,
    );
  }
  inputs.set(name.slice(0, -5), actual);
}
for (const name of list(join(app, 'src'))) {
  if (
    name.startsWith('ReplicatedStorage/Fury/') ||
    name.startsWith('ServerScriptService/Server/')
  ) {
    const alias = name.slice(name.indexOf('/') + 1, -5);
    assert.equal(inputs.get(alias), read(join(app, 'src', name)), name);
  } else put(name, read(join(app, 'src', name)));
}
for (const name of files.keys())
  assert.ok(inputs.has('Fury/shared/' + name.slice(0, -5)), name);
for (const name of ['Pony', 'Resources', 'Library'])
  inputs.set('Fury/' + name, read(join(local, name + '.luau')));
for (const clip of Object.keys(rig.clips))
  inputs.set('Fury/Poses/' + clip, read(join(local, 'Poses', clip + '.luau')));
const shows = linkShows(choreography, library);
for (const row of Object.values(choreography.clips)) {
  if (row.extra) {
    const tail = row.extra.id;
    inputs.set(
      'Fury/Shows/' + tail,
      read(join(local, 'Shows', tail + '.luau')),
    );
  }
  inputs.set(
    'Fury/Shows/' + row.id,
    read(join(local, 'Shows', row.id + '.luau')),
  );
}
const pools = { ...health.pools, show: choreography.peak };
const stats = {
  graph: report.graphDigest,
  projection: portable.graphDigest,
  rules,
  media,
  pools,
  recordings: health.reports.length,
  shows,
};
inputs.set(
  'Fury/Config',
  '-- Generated by scripts/stage.mjs using health, parity and media receipts.\nreturn ' +
    lua(stats) +
    '\n',
);
const metadata =
  '-- Generated by scripts/media/media.mjs from game and public masters.\nreturn ' +
  lua({ ...library, release: media }) +
  '\n';
assert.equal(
  digest(inputs.get('Fury/Library')),
  digest(metadata),
  'unbound artwork revision',
);
for (const [key, body] of inputs) {
  const { text, deps, offset } = bind(key, body, inputs);
  edges.set(key, deps);
  if (/^Fury\/shared\/(games_fury_src|packages)_audio_/.test(key))
    unshipped.push(key);
  else put(pathInPlace(key).join('/') + '.luau', text, deps, offset);
}
cycles(edges);
for (const [key, deps] of edges) {
  if (unshipped.includes(key)) continue;
  for (const dep of deps)
    assert.ok(!unshipped.includes(dep), 'studio-only module missing ' + dep);
}
for (const page of model.pages) {
  assert.equal(
    digest(readFileSync(join(local, page.id + '.png'))),
    page.digest,
    page.id,
  );
  const b64 = page.blocks
    .map((name, i) => {
      assert.equal(page.id + '_' + (i + 1), name);
      const src = read(join(local, 'Art', name + '.luau'));
      const match =
        /^-- Generated by scripts\/media\/media\.mjs from Fury public masters\.\nreturn "([a-zA-Z0-9+/=]{1,96000})"\n$/.exec(
          src,
        );
      assert.ok(match, name);
      put('ServerStorage/Art/' + name + '.luau', src);
      return match[1];
    })
    .join('');
  const bytes = Buffer.from(b64, 'base64');
  assert.equal(bytes.length, page.compressed);
  const raw = zstdDecompressSync(bytes);
  assert.equal(raw.length, page.width * page.height * 4);
  assert.equal(digest(raw), page.rawDigest);
  assert.deepEqual(library.pages[page.id], [
    page.width,
    page.height,
    page.blocks.length,
  ]);
}
const spec = studioProject(rules);
writeFileSync(join(project, 'default.project.json'), pretty(spec));
const counts = Object.fromEntries(
  services.map((service) => {
    const owned = scripts.filter((row) => row.file.startsWith(service + '/'));
    return [
      service,
      {
        files: owned.length,
        sourceBytes: owned.reduce((n, row) => n + row.length, 0),
      },
    ];
  }),
);
const receipt = {
  ...stats,
  clips: Object.keys(rig.clips).length,
  counts,
  logic: files.size - unshipped.length,
  offlineAudioOnly: unshipped,
  poseData: digest(pretty(rig)),
  choreography: digest(pretty(choreography)),
  sourceGraph: digest(pretty(scripts)),
  scripts,
};
writeFileSync(join(project, 'receipt.json'), pretty(receipt));
writeFileSync(
  join(work, 'stage.json'),
  pretty({
    relative: relative(work, project),
    graph: stats.graph,
    revision: receipt.sourceGraph,
  }),
);
writeSummary(counts, receipt.sourceGraph);
writeSummary(
  'Staged Studio-only project',
  relative(home, project),
  scripts.length,
  'sources,',
  model.pages.length,
  'private pages',
);
