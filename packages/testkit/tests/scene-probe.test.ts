import assert from 'node:assert/strict';
import test from 'node:test';
import { Container } from 'pixi.js';
import { sceneProbe } from '../src/index.ts';

/** A container labelled `label` (none for null) holding `children`. */
function node(label: string | null, ...children: Container[]): Container {
  const made = new Container();
  if (label !== null) made.label = label;
  for (const child of children) made.addChild(child);
  return made;
}

void test('sceneProbe lists a Pixi scene parent first in child order, labels joined into paths and an unlabelled child by its index', () => {
  const stage = node(
    'stage',
    node('back'),
    node('actors', node('pony'), node(null)),
  );
  assert.deepEqual(
    sceneProbe(stage).map((line) => line.path),
    [
      'stage',
      'stage/back',
      'stage/actors',
      'stage/actors/pony',
      'stage/actors/#1',
    ],
  );
});

void test('sceneProbe reads visibility, alpha, position, rotation and scale at 6 decimals, writing -0 as 0', () => {
  const pony = node('pony');
  pony.position.set(10.123_456_78, -0);
  pony.rotation = Math.PI;
  pony.scale.set(-1, 0.5);
  pony.alpha = 1 / 3;
  pony.visible = false;
  assert.ok(Object.is(pony.y, -0));
  assert.deepEqual(sceneProbe(node('stage', pony))[1], {
    path: 'stage/pony',
    visible: false,
    alpha: 0.333_333,
    x: 10.123_457,
    y: 0,
    rotation: 3.141_593,
    scaleX: -1,
    scaleY: 0.5,
  });
});

void test('sceneProbe follows a reorder: setChildIndex moving the front leg behind the body swaps their lines', () => {
  const body = node('body');
  const leg = node('leg');
  const rig = node('rig', body, leg);
  const order = () => sceneProbe(rig).map((line) => line.path);
  assert.deepEqual(order(), ['rig', 'rig/body', 'rig/leg']);
  rig.setChildIndex(leg, 0);
  assert.deepEqual(order(), ['rig', 'rig/leg', 'rig/body']);
});
