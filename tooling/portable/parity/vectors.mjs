import assert from 'node:assert/strict';
import { core, data, importGameSource, vectors } from '../runtime.mjs';
import { decode } from '../transport.mjs';
import { run } from './execute.mjs';
import { literal, quote } from './names.mjs';

const labels = ['x😀y', 'x\ud83dy', '\udc00', '', '\0', 'L\u2028R'];
const streams = [
  [-1, 'fury:offer', 2, 0],
  [0x80000000, 'fury:style', 0, -1],
  [0xffffffff, '🦄', 2 ** 53 - 1, -0],
  [0, 'fury:test', -9007199254740991],
  [7, 'fury:spawns'],
];
const edge = {
  queued: { '-1': [0, -0], 1: [] },
  checkpoint: null,
  pick: 0,
  exp: [5e-324, Number.MAX_VALUE, Number.MIN_SAFE_INTEGER],
  strings: labels,
  empty: {},
  flag: false,
};

function seedProbes(rng, reply) {
  let draws = 0;
  for (const { seed, u32 } of rng.random) {
    reply(
      'do local next=R.random(' +
        literal(seed) +
        '); local values={} for i=1,' +
        u32.length +
        ' do values[i]=uint(next()*4294967296) end print(table.concat(values,",")) end',
      (line) =>
        assert.deepEqual(line.split(',').map(Number), u32, 'seed ' + seed),
    );
    draws += u32.length;
  }
  for (const { text, value } of [
    ...rng.hashSeed,
    ...labels.map((text) => ({ text, value: core.hashSeed(text) })),
  ]) {
    reply('print(uint(R.hashSeed(' + quote(text) + ')))', (line) =>
      assert.equal(Number(line), value, 'seed label ' + JSON.stringify(text)),
    );
  }
  for (const args of streams) {
    reply(
      'print(uint(R.stream(' + args.map(literal).join(',') + ').s))',
      (line) =>
        assert.equal(
          Number(line),
          core.stream(...args).s,
          'stream ' + JSON.stringify(args),
        ),
    );
  }
  for (const args of [
    [1, 'bad#name'],
    [1, 'name', 1.5],
    [1, 'name', 2 ** 53],
  ]) {
    reply(
      'do local ok=pcall(R.stream,' +
        args.map(literal).join(',') +
        '); print(ok) end',
      (line) => assert.equal(line, 'false', 'invalid stream ' + args.join(' ')),
    );
  }
  return draws;
}

function mathProbes(math, reply) {
  let mathCases = 0;
  for (const [op, rows] of Object.entries(math.vectors)) {
    for (const [inputs, expected] of rows) {
      const params = inputs
        .map((h) => 'J.fromBits(' + quote(h) + ')')
        .join(',');
      reply('print(J.bits(D[' + quote(op) + '](' + params + ')))', (line) =>
        assert.equal(line, expected, op + '(' + inputs.join(',') + ')'),
      );
      mathCases++;
    }
  }
  return mathCases;
}

function historyProbes(reply) {
  const first = 'LLRR.LL';
  const other = 'LRRL.RR';
  for (const keys of [
    [],
    [first],
    [first, other, first],
    [first, other, first, other],
  ]) {
    const start = [keys.length - 2, -6, -1, -0.25, 0, 1.8, 12];
    const script = 'local t=' + literal(keys) + '; ';
    for (const index of start) {
      reply(
        'do ' +
          script +
          'print(J.lastIndexOf(t,' +
          quote(first) +
          ',' +
          index +
          ')) end',
        (output) =>
          assert.equal(Number(output), keys.lastIndexOf(first, index)),
      );
    }
    reply(
      'do ' + script + 'assert(J.reverse(t)==t); print(encode(t)) end',
      (line) => assert.deepEqual(decode(JSON.parse(line)), keys.toReversed()),
    );
  }
}

function compareProbes(lines, asserts) {
  const failures = [];
  for (const [i, line] of lines.entries()) {
    try {
      asserts[i](line);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    throw Error(
      failures.length +
        ' vector differences\n' +
        failures
          .slice(0, 8)
          .map((e) => e.message.slice(0, 300))
          .join('\n'),
    );
  }
}

/** Pass only inputs to the generated program. Check independent outputs on Node. */
export async function verifyVectors() {
  const { decodeVector } = await importGameSource(
    'packages/core/tests/support/vectors.ts',
  );
  const rng = data(vectors + '/rng-vectors.json');
  const math = data(vectors + '/dmath-vectors.json');
  const hashes = data(vectors + '/hash-vectors.json');
  const program = [
    'local J=require("./js")',
    'local R=require("./core_random")',
    'local D=require("./core_dmath").dmath',
    'local encode=require("./wire")',
    'local function uint(n) return string.format("%.0f",n) end',
  ];
  const asserts = [];
  function reply(code, check) {
    program.push(code);
    asserts.push(check);
  }
  for (const text of ['SP', 'R', '', 'A😀é']) {
    for (const index of [-2, 0, 1, 2, 3, 4]) {
      reply(
        'print(encode(J.text.charAt(' + quote(text) + ',' + index + ')))',
        (line) => assert.equal(decode(JSON.parse(line)), text.charAt(index)),
      );
    }
  }
  historyProbes(reply);
  const draws = seedProbes(rng, reply);
  const mathCases = mathProbes(math, reply);
  for (const test of [...hashes.hashes, ...hashes.errors]) {
    reply('print(encode(' + literal(test.value) + '))', (line) => {
      const input = decode(JSON.parse(line));
      assert.deepEqual(
        input,
        test.value,
        test.name + ' typed fixture transport',
      );
      const hash = () =>
        core.stateHash(decodeVector(input), { nonFinite: test.mode });
      if ('hash' in test) assert.equal(hash(), test.hash, test.name);
      else assert.throws(hash, (error) => error.path === test.path, test.name);
    });
  }
  reply('print(encode(' + literal(edge) + '))', (line) =>
    assert.deepEqual(decode(JSON.parse(line)), edge, 'typed boundary'),
  );
  const lines = run(program.join('\n') + '\n');
  assert.equal(lines.length, asserts.length, 'unexpected Luau output');
  compareProbes(lines, asserts);
  return {
    seeds: rng.random.length,
    draws,
    labels: rng.hashSeed.length + labels.length,
    streams: streams.length,
    invalidStreams: 3,
    kernels: Object.keys(math.vectors),
    mathCases,
    hashes: hashes.hashes.length,
    errorPaths: hashes.errors.length,
    edge: true,
  };
}
