import { Container, ParticleContainer, Sprite, Texture } from 'pixi.js';
import {
  AssetLoader,
  defineCatalog,
  webMedia,
} from '../../../../assets/src/index.ts';
import { createBudget, DEVICE_BUDGETS } from '../../../../core/src/index.ts';
import type { FixtureMount } from '../../../../testkit/src/index.ts';
import {
  createRenderHost,
  definePass,
  Labels,
  PASS_GLSL,
  ParticleField,
  type PassMode,
  type RenderHost,
} from '../../../src/index.ts';
import { afterLoss, draw, loseExtension, next } from '../gl.ts';

/** A shipped font face and a shipped picture; the font group is what RenderHost.font waits for. */
const catalog = defineCatalog({
  images: {
    faces: { url: '/arcade/faces.webp', bytes: 70_510, w: 576, h: 384 },
  },
  sounds: {},
  fonts: {
    nunito: {
      url: '/fonts/nunito-bold.woff2',
      bytes: 48_796,
      family: 'Nunito',
      weight: '700',
    },
  },
  groups: { title: ['faces', 'nunito'] },
  sizes: {
    title: {
      gpu: 576 * 384 * 4,
      imageCopies: 70_510,
      audio: 0,
      encodedAudio: 0,
    },
  },
});

type Id = keyof typeof catalog.entries;
type Group = keyof typeof catalog.groups;

/** A tint through every piece of the shader kit: hash, noise, fbm and all four varyings. */
function tint(id: string, mode: PassMode) {
  return definePass({
    id,
    essential: false,
    glsl: `${PASS_GLSL.hash}${PASS_GLSL.noise}uniform vec4 uTint;
void main() {
  vec4 c = texture(uTexture, vTextureCoord);
  float grain = fbm(vUnit * vSize.xy * 0.05) * vScale.x * vSize.z * 0.0;
#ifdef KILN_CHEAP
  finalColor = vec4(uTint.rgb * 0.5, 1.0) * c.a + grain;
#else
  finalColor = vec4(uTint.rgb, 1.0) * c.a + grain;
#endif
}
`,
    uniforms: {
      uTint: { value: new Float32Array([1, 0, 0, 1]), type: 'vec4<f32>' },
    },
    mode: () => mode,
  });
}

let root: HTMLElement | null = null;
let host: RenderHost<Id, Group> | null = null;

function current(): RenderHost<Id, Group> {
  if (host === null) throw new Error('open() a host first');
  return host;
}

/** A host on the root with the title group loaded (the picture and the font face). */
async function open() {
  host?.dispose();
  host = null;
  if (root === null) throw new Error('the fixture is not mounted');
  const loader = new AssetLoader(catalog, webMedia());
  const signal = new AbortController().signal;
  const report = await loader.load('title', { owner: {}, signal });
  if (report.outcome !== 'loaded') throw new Error('title did not load');
  const made = await createRenderHost<Id, Group>(root, {
    maxDpr: 1,
    budget: createBudget(DEVICE_BUDGETS.desktop),
    tier: 0,
    now: () => performance.now() / 1000,
    cpuCopy: 'bitmap',
    catalog,
    pictures: loader,
  });
  if (made === 'unsupported') return { unsupported: true };
  host = made;
  return { version: made.renderer.context.webGLVersion };
}

/**
 * The RGBA of the drawing buffer at (`x`, `y`) CSS px from the top left,
 * each channel to the nearest quarter (engines round a half to 127 or 128).
 */
function pixel(x: number, y: number): number[] {
  const gl = current().renderer.gl;
  const out = new Uint8Array(4);
  gl.readPixels(
    x,
    gl.drawingBufferHeight - 1 - y,
    1,
    1,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    out,
  );
  return [...out].map((channel) => Math.round((channel / 255) * 4) / 4);
}

/** Three white squares through a full, a cheap and an off pass; their colours before and after a lost context. */
async function passes() {
  const h = current();
  const scope = h.scope('run');
  const modes = ['full', 'cheap', 'off'] as const;
  for (const [i, mode] of modes.entries()) {
    const sprite = new Sprite(Texture.WHITE);
    sprite.setSize(80, 80);
    sprite.position.set(20 + i * 100, 50);
    sprite.filters = [h.passes.use(tint(`tint-${mode}`, mode), scope).filter];
    h.stage.addChild(sprite);
  }
  await h.warm();
  draw(h);
  const before = modes.map((_, i) => pixel(60 + i * 100, 90));
  const ext = loseExtension(h);
  const restored = next(h, 'restored');
  ext.loseContext();
  await afterLoss();
  ext.restoreContext();
  await restored;
  draw(h);
  const after = modes.map((_, i) => pixel(60 + i * 100, 90));
  return { live: h.passes.live(), before, after };
}

/** Installs the label font from the loaded face, pumping frames as the host would, and draws one label. */
async function labels() {
  const h = current();
  let ready = false;
  const font = h
    .font(
      {
        name: 'kiln-label',
        family: 'Nunito',
        size: 40,
        stroke: { color: 0x000000, width: 6 },
      },
      h.scope('game'),
    )
    .finally(() => {
      ready = true;
    });
  for (let frame = 0; frame < 60 && !ready; frame += 1) {
    h.render();
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
  const layer = h.stage.addChild(new Container());
  const shown = new Labels(layer, await font);
  shown.fit(320);
  shown.show({ tick: 0, hz: 120 }, 'YEET!', 160, 90, {
    color: 0xff0000,
    size: 40,
  });
  shown.frame({ tick: 30, alpha: 0, hz: 120 });
  const lit = draw(h).lit;
  const [text] = layer.children;
  return { lit, width: Math.round(text?.width ?? 0), live: h.live('game') };
}

/** Sixty-four particles drawn, then stepped past their life. */
function particles() {
  const h = current();
  const field = new ParticleField(64, [Texture.WHITE]);
  for (let i = 0; i < 64; i += 1)
    field.spawn({ x: 20 + i * 4, y: 90, vx: 0, vy: 0, life: 0.5, size: 3 });
  const into = h.stage.addChild(new ParticleContainer());
  field.draw(into, 1);
  const lit = draw(h).lit;
  for (let tick = 0; tick < 61; tick += 1) field.step(1 / 120, 1000);
  field.draw(into, 1);
  return { lit, count: field.count, after: draw(h).lit };
}

/** The render draw fixture: passes, labels and particles on a real WebGL2 context. */
const mount: FixtureMount = (element) => {
  root = element;
  element.style.width = '320px';
  element.style.height = '180px';
  return { open, passes, labels, particles };
};

export default mount;
