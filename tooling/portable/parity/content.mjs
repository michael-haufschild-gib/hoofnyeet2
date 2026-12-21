import assert from 'node:assert/strict';
import { core } from '../runtime.mjs';
import { inspectStaticData } from '../vectors.mjs';
import { decode } from '../transport.mjs';
import { moduleName, quote } from './names.mjs';
import { run } from './execute.mjs';

/** Require every generated runtime module before replay, then compare the actual immutable data exports. */
export async function verifyContent(meta) {
  const expected = await inspectStaticData(
    meta.modules.map((row) => row.source),
  );
  const commands = [
    'local encode=require("./wire")',
    'local catalog=require("./catalog")',
  ];
  for (const { source } of meta.modules) {
    const path = quote('./' + moduleName(source));
    commands.push(
      'do local value=require(' +
        path +
        '); assert(type(value)=="table",' +
        path +
        '.." "..tostring(value)) end',
    );
  }
  for (const { source, symbol } of expected) {
    commands.push(
      'print(encode(catalog[' + quote(source + '#' + symbol) + ']))',
    );
  }
  const results = run(commands.join('\n') + '\n');
  assert.equal(results.length, expected.length);
  for (const [i, actual] of results.entries()) {
    const { source, symbol, hash: reference } = expected[i];
    const restored = decode(JSON.parse(actual));
    assert.equal(core.stateHash(restored), reference, source + '#' + symbol);
  }
  return expected;
}
