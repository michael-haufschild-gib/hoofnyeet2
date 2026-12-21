import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type BitmapFont,
  BitmapText,
  Cache,
  CanvasPool,
  Container,
  Text,
  TextStyle,
  TexturePool,
} from 'pixi.js';
import {
  FONT_WAIT_FRAMES,
  LABEL_FEEL,
  LabelFont,
  Labels,
} from '../src/index.ts';
import { pooledBytes } from '../src/meter.ts';
import {
  flush,
  mockTimers,
  openHost,
  openPhoneHost,
  outage,
  type Rig,
} from './support/host.ts';

const HZ = 120;
const SPEC = {
  name: 'popup',
  family: 'Lilita One',
  size: 40,
  stroke: { color: 0x1c0a14, width: 7 },
};

/** A rig with its display face loaded, and the font installed in the game scope. */
async function withFont(): Promise<{ rig: Rig; font: LabelFont }> {
  const rig = await openHost();
  rig.page.doc.fonts.add('Lilita One', 'loaded');
  const font = rig.host.font(SPEC, rig.host.scope('game'));
  rig.host.render();
  rig.host.render();
  return { rig, font: await font };
}

void test('RenderHost.font waits while its face is unloaded, then one more frame, and installs a bitmap font the game scope owns', async () => {
  const rig = await openHost();
  const face = rig.page.doc.fonts.add('Lilita One', 'loading');
  let font: LabelFont | null = null;
  void rig.host.font(SPEC, rig.host.scope('game')).then((f) => (font = f));
  for (let frame = 0; frame < 5; frame += 1) {
    rig.host.render();
    await flush();
  }
  assert.equal(font, null);
  face.status = 'loaded';
  rig.host.render();
  await flush();
  assert.equal(font, null);
  rig.host.render();
  await flush();
  assert.equal(font !== null, true);
  assert.deepEqual(rig.host.live('game'), ['page/game:font:popup']);
  assert.ok(rig.page.doc.fonts.checked.includes('40px "Lilita One"'));
  rig.host.dispose();
});

void test('RenderHost.font rejects with an [AGENT FIX] once its face has not loaded for FONT_WAIT_FRAMES frames', async () => {
  const rig = await openHost();
  const font = rig.host.font(
    { ...SPEC, family: 'Missing Sans' },
    rig.host.scope('game'),
  );
  for (let frame = 0; frame <= FONT_WAIT_FRAMES; frame += 1) {
    rig.host.render();
    await Promise.resolve();
  }
  await assert.rejects(
    font,
    /\[AGENT FIX\]: font family Missing Sans did not load within 300 frames/,
  );
  rig.host.dispose();
});

void test('a label font meters its glyph pages, and freeing its scope uninstalls it', async () => {
  const { rig, font } = await withFont();
  assert.ok(font.bytes() >= 512 * 512 * 4);
  assert.equal(Cache.has('popup-bitmap'), true);
  rig.host.scope('game').dispose();
  assert.deepEqual(
    [rig.host.live('game'), Cache.has('popup-bitmap')],
    [[], false],
  );
  rig.host.dispose();
});

void test('a compact font packs only requested characters onto its first page and shares it across sizes', async () => {
  const rig = await openHost();
  rig.page.doc.fonts.add('Lilita One', 'loaded');
  const ready = rig.host.font(
    { ...SPEC, chars: 'HO!2', shadow: 3 },
    rig.host.scope('level'),
  );
  rig.host.render();
  rig.host.render();
  const font = await ready;
  const page = Cache.get<BitmapFont>('popup-bitmap');
  assert.deepEqual(Object.keys(page.chars).sort(), ['!', '2', 'H', 'O']);
  assert.equal(page.pages.length, 1);
  const bytes = font.bytes();
  assert.equal(bytes, 5_592_404);
  const label = new BitmapText({
    text: 'HOO!',
    style: { fontFamily: font.name, fontSize: 30 },
  });
  const width = label.width;
  assert.ok(width > 0);
  label.style.fontSize = 60;
  assert.equal(label.width, 2 * width);
  label.text = '2';
  assert.ok(label.width > 0 && label.width < width);
  assert.equal(font.bytes(), bytes);
  assert.equal(page, Cache.get('popup-bitmap'));
  label.destroy();
  rig.host.dispose();
  assert.equal(Cache.has('popup-bitmap'), false);
});

void test('heavy outlined lettering fits 64 glyphs on two mipped pages with the same advances and room around the ink', async (t) => {
  const { host } = await openPhoneHost(t);
  const font = host.scope('level').own(
    new LabelFont(
      {
        ...SPEC,
        size: 68,
        stroke: { color: 0, width: 68 / 6 },
        shadow: 3.1,
        chars:
          'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+!',
      },
      1,
    ),
  );
  const ink = Cache.get<BitmapFont>('popup-bitmap');
  assert.equal(ink.pages.length, 2);
  assert.equal(font.bytes(), 2_796_200);
  for (const glyph of Object.values(ink.chars)) {
    const z = glyph.texture?.source.resolution;
    assert.equal(z, 0.68);
    assert.equal(Math.round(glyph.xAdvance), 55);
    assert.ok(-glyph.xOffset * z >= 6);
    assert.equal(glyph.xOffset, glyph.yOffset);
  }
});

void test('matching phone captions keep one 2× canvas and report it once across restore and retirement', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  mockTimers(t);
  const style = new TextStyle({ fontSize: 26 });
  const pair = () => new Text({ text: 'TRACK RECORD', style });
  const first = host.stage.addChild(pair());
  const second = host.stage.addChild(pair());
  const draw = () => {
    host.invalidate();
    host.render();
    return [budget.used('gpu'), pooledBytes()];
  };
  const globalPool = t.mock.method(CanvasPool, 'getOptimalCanvasAndContext');
  const bytes = 352 * 56 * 4;
  assert.deepEqual(draw(), [bytes, 0]);
  assert.equal(globalPool.mock.callCount(), 0);
  const text = host.renderer.canvasText;
  assert.equal(text.getReferenceCount(first.styleKey), 2);
  const sample = text.getManagedTexture(first);
  assert.deepEqual(
    [sample.frame.width, sample.frame.height, sample.source.resolution],
    [172, 26, 2],
  );
  text.decreaseReferenceCount(first.styleKey);
  first.destroy();
  assert.deepEqual(draw(), [bytes, 0]);
  await outage(t, rig);
  assert.deepEqual(draw(), [bytes, 0]);
  second.destroy();
  assert.deepEqual(draw(), [bytes, 0]);
  host.resize({ width: 390, height: 844, dpr: 2 });
  assert.deepEqual(draw(), [0, 0]);
});

void test('a failed caption checkout restores both public pool sizing methods before another host draws', async (t) => {
  const { host } = await openPhoneHost(t);
  const canvas = Reflect.get(CanvasPool, 'getOptimalSize');
  const texture = Reflect.get(TexturePool, 'getOptimalTexture');
  const release = Reflect.get(TexturePool, 'returnTexture');
  const broken = new Text({ text: 'fault' });
  Object.defineProperty(broken, 'styleKey', {
    get() {
      throw new Error('no style');
    },
  });
  assert.throws(
    () => host.renderer.canvasText.getManagedTexture(broken),
    /no style/,
  );
  assert.equal(Reflect.get(CanvasPool, 'getOptimalSize'), canvas);
  assert.equal(Reflect.get(TexturePool, 'getOptimalTexture'), texture);
  assert.equal(Reflect.get(TexturePool, 'returnTexture'), release);
  broken.destroy();
});

void test('a label pops in at its tick, rises 70 px a second, swells then settles, fades over its last 35 %, and goes at the end of its span', async () => {
  const { rig, font } = await withFont();
  const layer = new Container();
  const labels = new Labels(layer, font);
  labels.fit(800);
  labels.show({ tick: 120, hz: HZ }, 'YEET', 400, 300, {
    color: 0xff0000,
    size: 20,
    span: 1,
  });
  const [text] = layer.children;
  assert.deepEqual(
    [layer.children.length, text?.tint, text?.scale.x],
    [1, 0xff0000, 0.5],
  );
  labels.frame({ tick: 120, alpha: 0, hz: HZ });
  assert.deepEqual([text?.y, text?.scale.x, text?.alpha], [300, 0.5 * 0.6, 1]);
  labels.frame({ tick: 180, alpha: 0, hz: HZ });
  assert.deepEqual(
    [text?.y, text?.scale.x],
    [300 + LABEL_FEEL.rise * 0.5, 0.5],
  );
  labels.frame({ tick: 180, alpha: 0.5, hz: HZ });
  assert.equal(
    Math.round((text?.y ?? 0) * 1e9),
    Math.round((300 + LABEL_FEEL.rise * (60.5 / HZ)) * 1e9),
  );
  labels.frame({ tick: 136, alpha: 0, hz: HZ });
  assert.equal(
    Math.round((text?.scale.x ?? 0) * 1e9),
    Math.round(0.5 * (0.6 + (16 / 120 / 0.15) * 0.6) * 1e9),
  );
  labels.frame({ tick: 210, alpha: 0, hz: HZ });
  assert.equal(
    Math.round((text?.alpha ?? 0) * 1000),
    Math.round((0.25 / 0.35) * 1000),
  );
  labels.frame({ tick: 240, alpha: 0, hz: HZ });
  assert.deepEqual([layer.children.length, labels.count], [0, 0]);
  rig.host.dispose();
});

void test('a second label at a taken spot nudges clear of the first; the same words are hushed for their hush anywhere and a quarter second nearby', async () => {
  const { rig, font } = await withFont();
  const layer = new Container();
  const labels = new Labels(layer, font);
  labels.fit(800);
  const at = { tick: 0, hz: HZ };
  labels.show(at, 'KICK', 400, 300);
  labels.show(at, 'PUNCH', 400, 300);
  assert.deepEqual(
    layer.children.map((child) => [child.x, child.y]),
    [
      [400, 300],
      [400, 300 - 24],
    ],
  );
  labels.show({ tick: 12, hz: HZ }, 'KICK', 410, 300);
  assert.equal(labels.count, 2);
  labels.show({ tick: 60, hz: HZ }, 'KICK', 410, 300);
  assert.equal(labels.count, 3);
  labels.show({ tick: 61, hz: HZ }, 'COMBO', 100, 100, { hush: 1 });
  labels.show({ tick: 150, hz: HZ }, 'COMBO', 700, 500, { hush: 1 });
  assert.equal(labels.count, 4);
  rig.host.dispose();
});

void test('labels keep inside the screen sides, and past 14 up a new one retires the oldest', async () => {
  const { rig, font } = await withFont();
  const layer = new Container();
  const labels = new Labels(layer, font);
  labels.fit(200);
  labels.show({ tick: 0, hz: HZ }, 'EDGE', 0, 100);
  const [edge] = layer.children;
  assert.ok(
    (edge?.x ?? 0) > 0 &&
      (edge?.x ?? 0) - (edge?.width ?? 0) / 2 >= LABEL_FEEL.edge - 1e-9,
  );
  for (let i = 0; i < 15; i += 1)
    labels.show({ tick: i, hz: HZ }, `W${i}`, 100, 100 + i * 40);
  const words = layer.children.map((child) =>
    child instanceof BitmapText ? child.text : '',
  );
  assert.deepEqual(
    words,
    Array.from({ length: 14 }, (_, i) => `W${i + 1}`),
  );
  labels.destroy();
  assert.equal(layer.children.length, 0);
  rig.host.dispose();
});

/** Each label in `layer` as [words, x, y, rotation, scale, alpha]. */
function poses(layer: Container): (string | number)[][] {
  return layer.children.map((child) => [
    child instanceof BitmapText ? child.text : '',
    child.x,
    child.y,
    child.rotation,
    child.scale.x,
    child.alpha,
  ]);
}

void test('labels framed every tick and every fourth tick stand, tilt, swell and fade the same at every tick both draw, though spent labels linger longer between sparse frames', async () => {
  const { rig, font } = await withFont();
  const shows = new Map([
    [0, 'A'],
    [91, 'B'],
    [92, 'C'],
    [130, 'D'],
    [181, 'E'],
    [182, 'F'],
    [183, 'G'],
  ]);
  const play = (every: number) => {
    const layer = new Container();
    const labels = new Labels(layer, font);
    labels.fit(800);
    const seen = new Map<number, (string | number)[][]>();
    for (let tick = 0; tick <= 300; tick += 1) {
      const words = shows.get(tick);
      if (words !== undefined) labels.show({ tick, hz: HZ }, words, 400, 300);
      if (tick % every !== 0) continue;
      labels.frame({ tick, alpha: 0.5, hz: HZ });
      seen.set(tick, poses(layer));
    }
    labels.destroy();
    return seen;
  };
  const everyTick = play(1);
  const everyFourth = play(4);
  assert.equal(everyFourth.size, 76);
  for (const [tick, drawn] of everyFourth)
    assert.deepEqual(drawn, everyTick.get(tick), `tick ${tick}`);
  const tilts = (tick: number) =>
    (everyFourth.get(tick) ?? []).map(([words, , , rotation]) => [
      words,
      rotation,
    ]);
  assert.deepEqual(tilts(92), [
    ['B', -0.06],
    ['C', 0],
  ]);
  assert.deepEqual(tilts(184), [
    ['D', 0.06],
    ['E', 0.06],
    ['F', 0.06],
    ['G', -0.06],
  ]);
  rig.host.dispose();
});
