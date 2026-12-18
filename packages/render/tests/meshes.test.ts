import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, Shader } from 'pixi.js';
import { MESH_VERTEX, unitQuad, warmMesh } from '../src/index.ts';
import { openHost } from './support/host.ts';

/** A fragment painting the quad's UVs, tinted as MESH_VERTEX hands it. */
const UV_FRAGMENT = `in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uProbe;
void main() {
  finalColor = vec4(vUV, uProbe, 1.0) * vColor;
}
`;

/** A mesh over a unit quad rooted at its left edge, on the kit's mesh stage. */
function uvMesh() {
  const shader = Shader.from({
    gl: { vertex: MESH_VERTEX, fragment: UV_FRAGMENT },
    resources: { probe: { uProbe: { value: 1, type: 'f32' } } },
  });
  return new Mesh({ geometry: unitQuad(0, -0.5), shader });
}

void test('unitQuad(-0.5, 0) spans one unit from its corner with UVs 0 to 1 and two triangles in 16-bit indices', () => {
  const quad = unitQuad(-0.5, 0);
  assert.deepEqual([...quad.positions], [-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1]);
  assert.deepEqual([...quad.uvs], [0, 0, 1, 0, 1, 1, 0, 1]);
  assert.ok(quad.indexBuffer.data instanceof Uint16Array);
  assert.deepEqual([...quad.indexBuffer.data], [0, 1, 2, 0, 2, 3]);
  quad.destroy(true);
});

void test('warmMesh compiles a mesh on MESH_VERTEX before any frame shows it, frees its scratch texture, and leaves the mesh, its geometry and its shader in use', async () => {
  const rig = await openHost();
  const mesh = uvMesh();
  const compiled = () =>
    rig.gl().sources.filter((source) => source.includes('uProbe')).length;
  assert.equal(compiled(), 0);
  const textures = rig.gl().textures;
  warmMesh(rig.host.renderer, mesh);
  assert.equal(compiled(), 1);
  assert.ok(
    rig.gl().sources.some((source) => source.includes('uWorldColorAlpha')),
  );
  assert.equal(rig.gl().textures, textures);
  assert.equal(mesh.destroyed, false);
  assert.deepEqual([...mesh.geometry.indexBuffer.data], [0, 1, 2, 0, 2, 3]);
  assert.equal(mesh.shader?.resources.probe.uniforms.uProbe, 1);
  rig.host.stage.addChild(mesh);
  rig.host.render();
  assert.equal(compiled(), 1);
  mesh.destroy();
  rig.host.dispose();
});
