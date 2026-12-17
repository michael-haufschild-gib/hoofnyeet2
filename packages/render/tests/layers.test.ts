import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite } from 'pixi.js';
import { openHost } from './support/host.ts';

void test('layers are containers under the stage in the order named, a slash nesting one in the layer before it, each labelled with its name', async () => {
  const { host } = await openHost();
  const layers = host.layers([
    'scene',
    'scene/backdrop',
    'scene/world',
    'scene/world/actors',
    'screen',
  ]);
  assert.deepEqual(
    host.stage.children.map((c) => c.label),
    ['scene', 'screen'],
  );
  assert.deepEqual(
    layers.get('scene').children.map((c) => c.label),
    ['scene/backdrop', 'scene/world'],
  );
  assert.equal(
    layers.get('scene/world/actors').parent,
    layers.get('scene/world'),
  );
  assert.deepEqual(layers.names, [
    'scene',
    'scene/backdrop',
    'scene/world',
    'scene/world/actors',
    'screen',
  ]);
  host.dispose();
});

void test('a layer named twice, or before its parent, is refused with an [AGENT FIX], and so is a second set in the same game', async () => {
  const { host } = await openHost();
  assert.throws(
    () => host.layers(['a', 'a']),
    /\[AGENT FIX\]: layer a is named twice/,
  );
  assert.throws(
    () => host.layers(['a/b', 'a']),
    /\[AGENT FIX\]: layer a\/b needs its parent layer a listed before it/,
  );
  const first = host.layers(['world']);
  assert.throws(
    () => host.layers(['world']),
    /\[AGENT FIX\]: this game already has its layers/,
  );
  assert.throws(
    () => first.get('sky' as 'world'),
    /\[AGENT FIX\]: there is no layer sky; the layers are world/,
  );
  host.dispose();
});

void test('the layers go with the game scope: off the stage and freed, what was drawn in them left to its owners, and the next game makes its own', async () => {
  const { host } = await openHost();
  const layers = host.layers(['world']);
  const world = layers.get('world');
  const pony = new Sprite();
  world.addChild(pony);
  assert.deepEqual(host.live('game'), ['page/game:layers']);
  host.scope('game').dispose();
  assert.deepEqual(
    [host.stage.children.length, world.destroyed, pony.destroyed, pony.parent],
    [0, true, false, null],
  );
  const next = host.layers(['world', 'screen']);
  assert.deepEqual(
    host.stage.children.map((c) => c.label),
    ['world', 'screen'],
  );
  assert.notEqual(next.get('world'), world);
  host.dispose();
});

void test('with debug on, render() throws an [AGENT FIX] when a shown sprite in a gameplay layer draws a picture that is not resident; other layers, hidden sprites, sprites with no texture and debug off draw', async () => {
  const rig = await openHost({ debug: true });
  const { host } = rig;
  const layers = host.layers(['backdrop', 'actors'], { gameplay: ['actors'] });
  const faces = host.scope('level').texture('faces');
  layers.get('backdrop').addChild(new Sprite(faces));
  layers.get('actors').addChild(new Sprite());
  host.render();
  const pony = layers.get('actors').addChild(new Sprite(faces));
  pony.visible = false;
  host.invalidate();
  host.render();
  pony.visible = true;
  host.invalidate();
  assert.throws(
    () => host.render(),
    /\[AGENT FIX\]: gameplay layer actors draws faces before its group is resident/,
  );
  await host.uploads.group('title', { loader: true });
  host.render();
  host.dispose();
  const quiet = await openHost();
  quiet.host
    .layers(['actors'], { gameplay: ['actors'] })
    .get('actors')
    .addChild(new Sprite(quiet.host.scope('level').texture('faces')));
  quiet.host.render();
  quiet.host.dispose();
});
