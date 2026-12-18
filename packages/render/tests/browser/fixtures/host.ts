import { AlphaFilter, Container, Sprite } from 'pixi.js';
import {
  AssetLoader,
  defineCatalog,
  webMedia,
} from '../../../../assets/src/index.ts';
import {
  createBudget,
  DEVICE_BUDGETS,
  type MemoryBudget,
} from '../../../../core/src/index.ts';
import type { FixtureMount } from '../../../../testkit/src/index.ts';
import {
  type CpuCopy,
  createRenderHost,
  type RenderEvent,
  type RenderHost,
} from '../../../src/index.ts';
import { pooledBytes } from '../../../src/meter.ts';
import { afterLoss, countTextures, draw, loseExtension, next } from '../gl.ts';

/** Shipped pictures of public/, sized as the catalog generator reads them; budgets meter them here, not from sizes. */
const catalog = defineCatalog({
  groups: { title: ['faces'], extra: ['wordmark', 'bank'] },
  images: {
    bank: { url: '/arcade/bank.webp', bytes: 32_748, w: 320, h: 320 },
    wordmark: {
      url: '/arcade/wordmark-816.avif',
      bytes: 63_958,
      w: 816,
      h: 628,
    },
    faces: { url: '/arcade/faces.webp', bytes: 70_510, w: 576, h: 384 },
  },
  sounds: {},
  fonts: {},
  sizes: {
    title: {
      gpu: 576 * 384 * 4,
      imageCopies: 70_510,
      audio: 0,
      encodedAudio: 0,
    },
    extra: { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 },
  },
});

type Id = keyof typeof catalog.entries;
type Group = keyof typeof catalog.groups;

/** One open host and what the specs read from it. */
interface Rig {
  readonly host: RenderHost<Id, Group>;
  readonly loader: AssetLoader<Id, Group>;
  readonly budget: MemoryBudget;
  readonly events: RenderEvent[];
}

/** The fixture root, sized so every engine draws the same buffer. */
let root: HTMLElement | null = null;
let rig: Rig | null = null;

function current(): Rig {
  if (rig === null) throw new Error('open() a host first');
  return rig;
}

/** Opens a host on the title group, its faces drawn over the whole canvas. */
async function open(copy: CpuCopy) {
  rig?.host.dispose();
  rig = null;
  if (root === null) throw new Error('the fixture is not mounted');
  const loader = new AssetLoader(catalog, webMedia());
  const owner = {};
  const signal = new AbortController().signal;
  for (const group of ['title', 'extra'] as const) {
    const report = await loader.load(group, { owner, signal });
    if (report.outcome !== 'loaded') throw new Error(`${group} did not load`);
  }
  const budget = createBudget(
    DEVICE_BUDGETS[copy === 'bitmap' ? 'desktop' : 'mobile'],
  );
  const host = await createRenderHost<Id, Group>(root, {
    maxDpr: 2,
    budget,
    tier: 0,
    now: () => performance.now() / 1000,
    cpuCopy: copy,
    catalog,
    pictures: loader,
  });
  if (host === 'unsupported') return { unsupported: true };
  const events: RenderEvent[] = [];
  for (const event of ['lost', 'restored', 'recreated', 'failed'] as const)
    host.on(event, () => events.push(event));
  await host.uploads.group('title', { loader: true });
  const faces = new Sprite(host.scope('page').texture('faces'));
  faces.setSize(320, 180);
  host.stage.addChild(faces);
  rig = { host, loader, budget, events };
  return {
    version: host.renderer.context.webGLVersion,
    batch: host.renderer.limits.maxBatchableTextures,
    closed: loader.bitmap('faces') === null,
    canvases: root.querySelectorAll('canvas').length,
    drawn: draw(host),
  };
}

/** Loses the context from inside a frame, then restores it; reports how that went. */
async function loseMidFrame() {
  const { host, events, loader } = current();
  const before = draw(host);
  const canvas = host.canvas;
  const ext = loseExtension(host);
  const trap = new Container();
  trap.onRender = () => {
    trap.onRender = null;
    ext.loseContext();
  };
  host.stage.addChild(trap);
  const lost = next(host, 'lost');
  host.invalidate();
  host.render();
  await lost;
  const gated = { state: host.state, drew: draw(host).lit };
  const start = performance.now();
  const restored = next(host, 'restored');
  await afterLoss();
  ext.restoreContext();
  await restored;
  const ms = performance.now() - start;
  host.stage.removeChild(trap);
  return {
    events,
    gated,
    ms,
    same: host.canvas === canvas,
    batch: host.renderer.limits.maxBatchableTextures,
    closed: loader.bitmap('faces') === null,
    match: draw(host).hash === before.hash,
  };
}

/** Loses the context right after the first picture of the extra group uploads under the loader. */
async function loseMidLoad() {
  const { host, events } = current();
  const gl = host.renderer.gl;
  const ext = loseExtension(host);
  const uploads: number[][] = [];
  const upload = gl.texImage2D.bind(gl);
  Reflect.set(gl, 'texImage2D', (...args: unknown[]) => {
    Reflect.apply(upload, gl, args);
    const pixels = args.at(-1);
    if (!(pixels instanceof ImageBitmap)) return;
    uploads.push([pixels.width, pixels.height]);
    if (uploads.length === 1) ext.loseContext();
  });
  const lost = next(host, 'lost');
  const load = host.uploads.group('extra', { loader: true });
  await lost;
  const restored = next(host, 'restored');
  await afterLoss();
  ext.restoreContext();
  await Promise.all([load, restored]);
  Reflect.deleteProperty(gl, 'texImage2D');
  const bank = new Sprite(host.scope('page').texture('bank'));
  host.stage.addChild(bank);
  const drawn = draw(host);
  host.stage.removeChild(bank);
  return {
    events,
    uploads,
    resident: host.uploads.resident('extra'),
    lit: drawn.lit,
  };
}

/** A restore whose owner throws once: the host recreates on a fresh canvas. */
async function forcedThrow() {
  const { host, events } = current();
  const before = draw(host);
  let throws = 1;
  host.scope('page').own({
    label: 'brittle',
    bytes: () => 0,
    restore: () => {
      if ((throws -= 1) >= 0) throw new Error('brittle could not rebuild');
    },
    dispose: () => undefined,
  });
  const old = host.canvas;
  const ext = loseExtension(host);
  const lost = next(host, 'lost');
  ext.loseContext();
  await lost;
  const recreated = next(host, 'recreated');
  await afterLoss();
  ext.restoreContext();
  await recreated;
  return {
    events,
    replaced: host.canvas !== old,
    oldAttached: old.isConnected,
    newLost: host.renderer.gl.isContextLost(),
    canvases: root?.querySelectorAll('canvas').length,
    batch: host.renderer.limits.maxBatchableTextures,
    failure: host.failure,
    match: draw(host).hash === before.hash,
  };
}

/** createRenderHost on a page whose canvases refuse webgl2. */
async function unsupported() {
  rig?.host.dispose();
  rig = null;
  if (root === null) throw new Error('the fixture is not mounted');
  const proto = HTMLCanvasElement.prototype;
  const getContext: unknown = Reflect.get(proto, 'getContext');
  if (typeof getContext !== 'function') throw new Error('no getContext');
  Reflect.set(
    proto,
    'getContext',
    function refuse(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind === 'webgl2'
        ? null
        : Reflect.apply(getContext, this, [kind, ...rest]);
    },
  );
  try {
    const host = await createRenderHost<Id, Group>(root, {
      maxDpr: 2,
      budget: createBudget(DEVICE_BUDGETS.desktop),
      tier: 0,
      now: () => performance.now() / 1000,
      cpuCopy: 'bitmap',
      catalog,
      pictures: new AssetLoader(catalog, webMedia()),
    });
    return {
      result: host === 'unsupported' ? host : 'host',
      canvases: root.querySelectorAll('canvas').length,
    };
  } finally {
    Reflect.set(proto, 'getContext', getContext);
  }
}

/** `n` runs, each a level of owners, targets and pooled sprites, then Again. */
function cycles(n: number) {
  const { host } = current();
  const textures = countTextures(host);
  const baseline = host.live();
  const trail = new Container();
  for (let cycle = 0; cycle < n; cycle += 1) {
    const run = host.scope('run');
    const level = host.scope('level');
    level.own({
      label: 'glow',
      bytes: () => 0,
      restore: () => undefined,
      dispose: () => undefined,
    });
    level.target({
      w: 64,
      h: 64,
      label: 'trail',
      redraw: (rt) => host.renderer.render({ container: trail, target: rt }),
    });
    run.target({
      w: 32,
      h: 32,
      label: 'badge',
      redraw: (rt) => host.renderer.render({ container: trail, target: rt }),
    });
    const sprites = level.pool(
      () => new Sprite(host.scope('page').texture('faces')),
      4,
    );
    const shown = Array.from({ length: 6 }, () =>
      host.stage.addChild(sprites.get()),
    );
    draw(host);
    for (const sprite of shown) {
      host.stage.removeChild(sprite);
      sprites.put(sprite);
    }
    run.dispose();
  }
  draw(host);
  return {
    live: host.live(),
    baseline,
    run: host.live('run'),
    level: host.live('level'),
    textures: textures(),
  };
}

/** A filter fills Pixi's texture pool; resize() empties it. */
function poolResize() {
  const { host, budget } = current();
  const faces = host.stage.children[0];
  if (faces === undefined) throw new Error('open() drew no faces');
  faces.filters = [new AlphaFilter({ alpha: 0.5 })];
  draw(host);
  host.fit();
  const filled = { pool: pooledBytes(), metered: budget.used('gpu') };
  host.resize({ width: 300, height: 160, dpr: 1 });
  host.fit();
  faces.filters = [];
  return {
    filled,
    emptied: pooledBytes(),
    metered: budget.used('gpu'),
    resolution: host.renderer.resolution,
  };
}

/**
 * The render fixture: a host on the root over an AssetLoader of shipped
 * pictures. open(copy) starts one; the other calls lose its context in a
 * frame or a load, force a recreate, refuse WebGL2, run 20 Agains, or fill
 * and resize the texture pool.
 */
const mount: FixtureMount = (element) => {
  root = element;
  element.style.width = '320px';
  element.style.height = '180px';
  return {
    open,
    loseMidFrame,
    loseMidLoad,
    forcedThrow,
    unsupported,
    cycles,
    poolResize,
  };
};

export default mount;
