import assert from 'node:assert/strict';
import { data, core, importGameSource, vectors } from './runtime.mjs';
import { encode, decode } from './transport.mjs';

function randomVectors(rng) {
  let draws = 0;
  for (const { seed, u32 } of rng.random) {
    const next = core.random(seed);
    for (const value of u32) {
      assert.equal(next() * 4294967296, value);
      draws++;
    }
  }
  for (const { text, value } of rng.hashSeed)
    assert.equal(core.hashSeed(text), value);
  assert.equal(core.hashSeed('x😀y'), core.hashSeed('x\ud83dy'));
  assert.equal(
    core.stream(-1, 'fury:offer', 2, 0).s,
    core.hashSeed('fury:offer#4294967295#2#0'),
  );
  return draws;
}

/** Replay the checked Kiln arithmetic and hash fixtures in the original runtime. */
export async function checkVectors() {
  const { fromBits, bitsOf } = await importGameSource(
    'packages/core/tests/support/ulps.ts',
  );
  const { decodeVector } = await importGameSource(
    'packages/core/tests/support/vectors.ts',
  );
  const rng = data(vectors + '/rng-vectors.json');
  const math = data(vectors + '/dmath-vectors.json');
  const hashes = data(vectors + '/hash-vectors.json');
  const draws = randomVectors(rng);
  let cases = 0;
  for (const [name, rows] of Object.entries(math.vectors)) {
    for (const [inputs, result] of rows) {
      assert.equal(
        bitsOf(core.dmath[name](...inputs.map(fromBits))),
        result,
        name + '(' + inputs + ')',
      );
      cases++;
    }
  }
  for (const { name, value, mode, hash } of hashes.hashes) {
    const input = decodeVector(value);
    assert.equal(core.stateHash(input, { nonFinite: mode }), hash, name);
    if (mode === 'throw')
      assert.equal(core.stateHash(decode(encode(input))), hash, name);
  }
  for (const { name, value, mode, path } of hashes.errors) {
    assert.throws(
      () => core.stateHash(decodeVector(value), { nonFinite: mode }),
      (e) => e.path === path,
      name,
    );
  }
  return {
    seeds: rng.random.length,
    draws,
    labels: rng.hashSeed.length,
    kernels: Object.keys(math.vectors),
    mathCases: cases,
    hashCases: hashes.hashes.length,
    errorPaths: hashes.errors.length,
  };
}

const candidates = [
  ['content/realms', ['REALMS', 'WAVES']],
  ['content/worlds', ['DISTRICTS', 'CIRCUIT']],
  ['chart/music', ['TITLE_TRACK', 'TRACKS']],
  ['footwork', ['FOOTWORK', 'CHORD_TICKS']],
  ['types/footwork', ['FOOT_STARTS', 'FOOT_ENDS', 'FOOT_SCORES']],
  ['gear/rank', ['HATS', 'MAX_HATS']],
  ['content/roster', ['ACTORS', 'SHEETS']],
  ['content/bosses', ['BOSS_ACTS']],
  ['chart/phrases', ['PHRASES', 'RUSHES', 'BONUS']],
  ['types/perk-ids', ['PERK_IDS', 'GADGETS', 'GADGET_LEVELS']],
  [
    'types/special',
    [
      'ORBITAL_STOP',
      'SPECIAL_POOL',
      'SPECIAL_DEBUT',
      'SPECIAL_TEETH',
      'OLD_BILL',
      'FORECAST',
      'ENCORES',
    ],
  ],
  ['types/auto', ['SUPERS']],
];

/** Select immutable exports from the same modules as the web game. */
export async function inspectStaticData(runtime = []) {
  const extra = [
    ['chart/rampart', ['RAMPART']],
    ['types/demolition', ['DEMOLITION_TARGETS']],
  ].filter(([m]) => runtime.includes('games/fury/src/sim/' + m + '.ts'));
  const rows = [];
  for (const [module, names] of [...candidates, ...extra]) {
    const source = 'games/fury/src/sim/' + module + '.ts';
    const exports = await importGameSource(source);
    for (const symbol of names) {
      const item = exports[symbol];
      const hash = core.stateHash(item);
      const wire = encode(item);
      const decoded = decode(JSON.parse(JSON.stringify(wire)));
      assert.equal(core.stateHash(decoded), hash, source + '#' + symbol);
      const count = typeof item === 'object' ? Object.keys(item).length : 1;
      rows.push({ source, symbol, count, hash });
    }
  }
  return rows;
}
