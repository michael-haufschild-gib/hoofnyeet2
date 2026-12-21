import assert from 'node:assert/strict';
import test from 'node:test';
import { studioCommand, studioProject } from '../scripts/project';

void test('A local place owns four service roots and has no asset or cloud identifiers', () => {
  assert.deepEqual(studioProject(42), {
    name: 'Hoof and Yeet R42',
    tree: {
      $className: 'DataModel',
      ReplicatedFirst: {
        $className: 'ReplicatedFirst',
        $path: 'src/ReplicatedFirst',
      },
      ReplicatedStorage: {
        $className: 'ReplicatedStorage',
        $path: 'src/ReplicatedStorage',
      },
      ServerScriptService: {
        $className: 'ServerScriptService',
        $path: 'src/ServerScriptService',
      },
      ServerStorage: {
        $className: 'ServerStorage',
        $path: 'src/ServerStorage',
      },
    },
  });
});
void test('Studio builds default to local output and pass one revision constraint through to the portable verifier', () => {
  assert.deepEqual(studioCommand([]), { mode: 'build', args: [] });
  assert.deepEqual(studioCommand(['--rules', '42']), {
    mode: 'build',
    args: ['--rules', '42'],
  });
  assert.deepEqual(studioCommand(['--', 'audit', '--rules', '42']), {
    mode: 'audit',
    args: ['--rules', '42'],
  });
  assert.deepEqual(studioCommand(['clean']), { mode: 'clean', args: [] });
  for (const mode of ['', 'publish', 'deploy', '--out', 'unknown', '../../']) {
    assert.throws(() => studioCommand([mode]), /build, audit or clean/);
  }
});
