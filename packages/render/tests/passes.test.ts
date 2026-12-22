import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite, Texture, TexturePool } from 'pixi.js';
import {
  definePass,
  type PassMode,
  reclaimLargeTargets,
  unownedPass,
} from '../src/index.ts';
import { pooledBytes } from '../src/meter.ts';
import { glOf } from './support/gl.ts';
import {
  countDraws,
  frames,
  mockTimers,
  openHost,
  outage,
} from './support/host.ts';

/** A tone pass: full at tiers 0-1, cheap at 2-3, never off. */
const TONE = definePass({
  id: 'tone',
  essential: true,
  glsl: `uniform vec4 uTone;
void main() {
  vec4 c = texture(uTexture, vTextureCoord);
#ifndef KILN_CHEAP
  c.rgb = mix(c.rgb, uTone.rgb, uTone.a);
#endif
  finalColor = c;
}
`,
  uniforms: {
    uTone: { value: new Float32Array([1, 0, 0, 0.5]), type: 'vec4<f32>' },
  },
  mode: (tier) => (tier < 2 ? 'full' : 'cheap'),
});

/** A costly glow: full at tier 0, cheap at 1, off at 2 and 3. */
const GLOW = definePass({
  id: 'glow',
  essential: false,
  glsl: 'uniform float uGlow;\nvoid main() { finalColor = texture(uTexture, vTextureCoord) * uGlow; }\n',
  uniforms: { uGlow: { value: 1, type: 'f32' } },
  mode: (tier): PassMode => (['full', 'cheap', 'off', 'off'] as const)[tier],
});

void test('definePass refuses an essential pass whose mode is off at any tier, naming the pass and the tier', () => {
  assert.throws(
    () =>
      definePass({
        id: 'vignette',
        essential: true,
        glsl: 'void main() { finalColor = texture(uTexture, vTextureCoord); }',
        uniforms: {},
        mode: (tier) => (tier === 3 ? 'off' : 'full'),
      }),
    /\[AGENT FIX\]: pass vignette is essential but its mode at tier 3 is 'off'/,
  );
});

void test('passes.use refuses a handle written by hand that turns an essential pass off at a tier, as definePass would', async () => {
  const { host } = await openHost();
  const forged = { ...TONE, modes: { ...TONE.modes, 3: 'off' as const } };
  assert.throws(
    () => host.passes.use(forged, host.scope('run')),
    /\[AGENT FIX\]: pass tone is essential but its mode at tier 3 is 'off'/,
  );
  assert.deepEqual(host.passes.live(), []);
  host.dispose();
});

void test('definePass refuses an empty id and a mode that is not full, cheap or off', () => {
  const base = { essential: false, glsl: '', uniforms: {} };
  assert.throws(
    () => definePass({ ...base, id: ' ', mode: () => 'full' }),
    /\[AGENT FIX\]: a pass needs an id/,
  );
  assert.throws(
    () => definePass({ ...base, id: 'odd', mode: () => JSON.parse('"half"') }),
    /pass odd gives mode half at tier 0/,
  );
});

void test('a defined pass fixes its mode per tier and wraps its GLSL in the kit header: version first, KILN_CHEAP only in the cheap variant', () => {
  assert.deepEqual(GLOW.modes, { 0: 'full', 1: 'cheap', 2: 'off', 3: 'off' });
  assert.ok(
    TONE.fragment.full.startsWith('#version 300 es\nin vec2 vTextureCoord;'),
  );
  assert.ok(
    TONE.fragment.cheap.startsWith(
      '#version 300 es\n#define KILN_CHEAP 1\nin vec2 vTextureCoord;',
    ),
  );
  for (const fragment of [TONE.fragment.full, TONE.fragment.cheap]) {
    assert.match(
      fragment,
      /in vec2 vUnit;\nin vec2 vScale;\nin vec4 vSize;\nout vec4 finalColor;\nuniform sampler2D uTexture;\nuniform vec4 uTone;/,
    );
    assert.equal(fragment.indexOf('#version'), 0);
  }
});

void test('a pass in use moves with the quality tier: governed down a tier at a time, the essential tone goes cheap and never off while the glow goes cheap, then off', async () => {
  const { host } = await openHost();
  const tone = host.passes.use(TONE, host.scope('run'));
  const glow = host.passes.use(GLOW, host.scope('level'));
  const seen = [host.passes.live()];
  const enabled = [[tone.filter.enabled, glow.filter.enabled]];
  let ms = 0;
  for (let step = 0; step < 3; step += 1) {
    const tier = host.quality.get();
    while (host.quality.get() === tier) ms = frames(host, ms, 0.5, true);
    seen.push(host.passes.live());
    enabled.push([tone.filter.enabled, glow.filter.enabled]);
  }
  assert.deepEqual(seen, [
    ['tone:full', 'glow:full'],
    ['tone:full', 'glow:cheap'],
    ['tone:cheap', 'glow:off'],
    ['tone:cheap', 'glow:off'],
  ]);
  assert.deepEqual(enabled, [
    [true, true],
    [true, true],
    [true, false],
    [true, false],
  ]);
  assert.equal(host.quality.get(), 3);
  assert.equal(
    (tone.filter.glProgram.fragment ?? '').includes('#define KILN_CHEAP 1'),
    true,
  );
  host.dispose();
});

void test('each use of a pass has its own uniforms: writing one leaves the other, and the definition, as declared', async () => {
  const { host } = await openHost();
  const a = host.passes.use(TONE, host.scope('run'));
  const b = host.passes.use(TONE, host.scope('run'));
  a.uniforms.uTone[0] = 0.25;
  assert.deepEqual([...b.uniforms.uTone], [1, 0, 0, 0.5]);
  assert.deepEqual([...TONE.uniforms.uTone.value], [1, 0, 0, 0.5]);
  host.dispose();
});

/** The fragment sources a context compiled for `id`'s programs, by mode. */
function compiled(sources: readonly string[], id: string): string[] {
  return sources
    .filter(
      (source) =>
        source.includes(`pass-${id}`) && source.includes('finalColor'),
    )
    .map((source) =>
      source.includes('#define KILN_CHEAP 1') ? 'cheap' : 'full',
    );
}

void test('warm() compiles the program of every mode a tier gives each pass before any frame draws it', async () => {
  const rig = await openHost();
  const { host } = rig;
  const tone = host.passes.use(TONE, host.scope('run'));
  host.passes.use(GLOW, host.scope('run'));
  assert.deepEqual(compiled(rig.gl().sources, 'tone'), []);
  await host.warm();
  assert.deepEqual(compiled(rig.gl().sources, 'tone'), ['full', 'cheap']);
  assert.deepEqual(compiled(rig.gl().sources, 'glow'), ['full', 'cheap']);
  assert.deepEqual(host.passes.live(), ['tone:full', 'glow:full']);
  assert.equal(
    (tone.filter.glProgram.fragment ?? '').includes('#define KILN_CHEAP'),
    false,
  );
  host.dispose();
});

void test('warm() on a driver that links no program rejects, naming the pass', async () => {
  const rig = await openHost();
  const { host } = rig;
  host.passes.use(GLOW, host.scope('run'));
  rig.gl().links = false;
  await assert.rejects(
    host.warm(),
    /pass glow: \d+ shader programs did not link/,
  );
  host.dispose();
});

void test('a pass compiles again when its context comes back, and one that will not link then recreates the renderer', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host } = rig;
  host.passes.use(GLOW, host.scope('run'));
  rig.gl().links = false;
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'recreated']);
  assert.match(
    host.failure ?? '',
    /pass glow: \d+ shader programs did not link/,
  );
  assert.deepEqual(compiled(glOf(host.canvas).sources, 'glow'), [
    'full',
    'cheap',
  ]);
  assert.equal(glOf(host.canvas).links, true);
  host.dispose();
});

void test('a pass goes with its scope: Again empties live() and destroys its filter, and its filter draws on a sprite meanwhile', async () => {
  const { host } = await openHost();
  const glow = host.passes.use(GLOW, host.scope('run'));
  const sprite = new Sprite();
  sprite.filters = [glow.filter];
  host.stage.addChild(sprite);
  host.render();
  assert.deepEqual(host.live('run'), ['page/game/run:pass:glow']);
  host.scope('run').dispose();
  assert.deepEqual([host.passes.live(), host.live('run')], [[], []]);
  assert.equal(glow.filter.glProgram, null);
  host.dispose();
});

void test('unownedPass of a pass with sampler uVisitor binds a white texture there, which the caller swaps for its own', () => {
  const pass = unownedPass(
    definePass({
      id: 'visitor',
      essential: false,
      glsl: 'uniform sampler2D uVisitor;\nvoid main() { finalColor = texture(uVisitor, vTextureCoord); }\n',
      uniforms: {},
      samplers: ['uVisitor'],
      mode: () => 'full',
    }),
  );
  const before: unknown = pass.filter.resources.uVisitor;
  const own = new Texture().source;
  pass.filter.resources.uVisitor = own;
  assert.deepEqual(
    [before === Texture.WHITE.source, pass.filter.resources.uVisitor === own],
    [true, true],
  );
  pass.dispose();
});

void test('a pass with no uniforms of its own binds no uniform group, which Pixi would mix up with the filter uniforms at bind', () => {
  const pass = unownedPass(
    definePass({
      id: 'bare',
      essential: false,
      glsl: 'void main() { finalColor = texture(uTexture, vTextureCoord); }\n',
      uniforms: {},
      mode: () => 'full',
    }),
  );
  const group: unknown = pass.filter.resources.passUniforms;
  assert.equal(group, undefined);
  pass.dispose();
});

void test('the same rounded drawing box still repaints on retry and a density change retires its saved target', async (t) => {
  const rig = await openHost();
  const { host } = rig;
  t.after(() => host.dispose());
  host.render();
  const draws = countDraws(rig);
  const aura = TexturePool.getOptimalTexture({ width: 1024, height: 1024 });
  TexturePool.returnTexture(aura);
  host.resize({ width: 800.4, height: 449.6, dpr: 3 });
  host.render();
  host.render();
  assert.deepEqual([draws(), aura.destroyed], [1, false]);
  host.resize({ width: 800, height: 450, dpr: 1.5 });
  host.render();
  assert.deepEqual(
    [draws(), aura.destroyed, host.canvas.width],
    [2, true, 1200],
  );
});

const MB = 1024 * 1024;

void test('Again on desktop reuses the same two effect buffers and discards every level-owned surface', async (t) => {
  const { host, budget } = await openHost();
  t.after(() => host.dispose());
  const full = { width: 2048, height: 2048 };
  const flash = TexturePool.getOptimalTexture(full);
  const aura = TexturePool.getOptimalTexture({ width: 1024, height: 1024 });
  TexturePool.returnTexture(flash);
  TexturePool.returnTexture(aura);
  for (let attempt = 0; attempt < 12; attempt++) {
    const old = host.scope('level');
    const mark = old.target({
      w: 120,
      h: 32,
      label: 'hoof',
      redraw: () => undefined,
    });
    host.fit();
    host.retryLevel();
    host.resize({ width: 800, height: 450, dpr: 3 });
    assert.deepEqual(
      [old.disposed, mark.destroyed, host.live('level')],
      [true, true, []],
    );
    assert.notEqual(host.scope('level'), old);
    assert.deepEqual([pooledBytes(), budget.used('gpu')], [20 * MB, 20 * MB]);
    const next = TexturePool.getOptimalTexture(full);
    assert.equal(next, flash);
    TexturePool.returnTexture(next);
  }
  host.scope('run').dispose();
  assert.deepEqual(
    [flash.destroyed, aura.destroyed, pooledBytes(), budget.used('gpu')],
    [true, true, 0, 0],
  );
});

void test('a desktop retry retires a small effect buffer if it would spend even one byte of the transition reserve', async (t) => {
  const { host, budget } = await openHost();
  t.after(() => host.dispose());
  host.scope('level');
  const other = budget.caps.gpu - 32 * MB + 1;
  budget.hold('test:other', 'gpu', other);
  const aura = TexturePool.getOptimalTexture({ width: 1024, height: 1024 });
  TexturePool.returnTexture(aura);
  host.retryLevel();
  assert.deepEqual(
    [aura.destroyed, pooledBytes(), budget.used('gpu')],
    [true, 0, other],
  );
});

void test('on a phone Again frees even a small idle target before the next opening', async (t) => {
  const { host, budget } = await openHost({ cpuCopy: 'encoded' });
  t.after(() => host.dispose());
  host.scope('level');
  const target = TexturePool.getOptimalTexture({ width: 512, height: 512 });
  TexturePool.returnTexture(target);
  host.fit();
  host.retryLevel();
  assert.deepEqual(
    [target.destroyed, pooledBytes(), budget.used('gpu')],
    [true, 0, 0],
  );
});

void test('a desktop blast keeps its two hot surfaces until they would consume the transition reserve', async (t) => {
  const { host, budget } = await openHost();
  t.after(() => host.dispose());
  const view = { width: 2048, height: 2048 };
  const scene = TexturePool.getOptimalTexture(view);
  const blast = TexturePool.getOptimalTexture(view);
  TexturePool.returnTexture(scene);
  TexturePool.returnTexture(blast);
  const other = budget.caps.gpu - 60 * MB;
  budget.hold('test:other', 'gpu', other);
  assert.equal(reclaimLargeTargets(host.renderer), 32 * MB);
  assert.equal(budget.used('gpu'), other + 32 * MB);
  const next = TexturePool.getOptimalTexture(view);
  assert.equal(next, blast);
  TexturePool.returnTexture(next);
  budget.hold('test:other', 'gpu', other + 1);
  assert.equal(reclaimLargeTargets(host.renderer), 0);
  assert.equal(budget.used('gpu'), other + 1);
  assert.deepEqual([scene.destroyed, blast.destroyed], [true, true]);
});

void test('a tablet releases large passes even when its GPU budget has space for another surface', async (t) => {
  const { host } = await openHost({ cpuCopy: 'encoded' });
  t.after(() => host.dispose());
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 2048, height: 2048 }),
  );
  assert.equal(reclaimLargeTargets(host.renderer), 0);
  assert.equal(pooledBytes(), 0);
});
