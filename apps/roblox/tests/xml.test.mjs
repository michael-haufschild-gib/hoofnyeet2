import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { python } from '../scripts/runner.mjs';
import { tmpdir } from 'node:os';
import { digest } from '../../../tooling/portable/identity.mjs';
import { STUDIO_SERVICES } from '../scripts/project.ts';

const source =
  'local runtime=game:GetService("RunService")\nif not runtime:IsStudio() then return end\n';
function item(kind, name, children = '', body = '') {
  const code = body
    ? '<ProtectedString name="Source">' + body + '</ProtectedString>'
    : '';
  return (
    '<Item class="' +
    kind +
    '"><Properties><string name="Name">' +
    name +
    '</string>' +
    code +
    '</Properties>' +
    children +
    '</Item>'
  );
}
function xml(body) {
  const services = STUDIO_SERVICES.map((id) => {
    const client = id === 'ReplicatedFirst';
    if (!client && id !== 'ServerScriptService') return item(id, id);
    return item(
      id,
      id,
      item(client ? 'LocalScript' : 'Script', 'Boot', '', body),
    );
  });
  return '<roblox>' + services.join('') + '</roblox>';
}
void test('XML audit verifies both entry guards even when a changed body has a matching digest', () => {
  const folder = mkdtempSync(join(tmpdir(), 'fury-readback-'));
  const place = join(folder, 'fixture.rbxlx');
  const receipt = join(folder, 'fixture.json');
  function stage(body) {
    const files = [
      'ReplicatedFirst/Boot.client.luau',
      'ServerScriptService/Boot.server.luau',
    ];
    const scripts = files.map((file) => ({
      file,
      length: Buffer.byteLength(body),
      digest: digest(body),
    }));
    writeFileSync(receipt, JSON.stringify({ scripts }));
  }
  const check = () => JSON.parse(python('inspect', [place, receipt]));
  try {
    stage(source);
    writeFileSync(place, xml(source));
    assert.equal(check().exactSources, 2);
    const changed = 'print(1)';
    writeFileSync(place, xml(changed));
    assert.throws(check, /AssertionError.*Boot/);
    stage(changed);
    assert.throws(check, /AssertionError/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
