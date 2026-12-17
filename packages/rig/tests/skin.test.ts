import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attachmentAt,
  type Attachment,
  composeSkin,
  type Rig,
  type Skin,
  skinAttachment,
  slotAt,
} from '../src/index.ts';
import { ARM, compiled } from './fixtures/arm.ts';
import { MINI } from './fixtures/mini.ts';
import { PONY } from './fixtures/pony.ts';
import { refusal } from './support/refusal.ts';

const mini = compiled(MINI);

/** What `skin` shows on slot `slot` under `name`: its frame, its type or 'nothing'. */
function shows(r: Rig, skin: Skin, slot: string, name: string): string {
  const index = r.attachmentIndex.get(name) ?? -1;
  const a: Attachment | null = skinAttachment(r, skin, slotAt(r, slot), index);
  if (a === null) return 'nothing';
  return 'frame' in a ? a.frame : a.type;
}

/** Every (slot, name) MINI's skins mention, as shown by `skin`. */
function miniShows(skin: Skin): string[] {
  return [
    shows(mini, skin, 'leg', 'thigh'),
    shows(mini, skin, 'leg', 'outline'),
    shows(mini, skin, 'shin', 'shin'),
    shows(mini, skin, 'mark', 'tip'),
    shows(mini, skin, 'leg', 'shin'),
  ];
}

void test('composeSkin layers bruised over default: the bruised thigh replaces the plain one and default keeps the outline, shin and tip', () => {
  assert.deepEqual(miniShows(composeSkin(mini, ['default', 'bruised'])), [
    'legs/thigh-bruised',
    'hull',
    'legs/whole',
    'point',
    'nothing',
  ]);
});

void test('composeSkin lets the later layer win each slot and name: default over bruised shows the plain thigh again', () => {
  assert.deepEqual(miniShows(composeSkin(mini, ['bruised', 'default'])), [
    'legs/thigh',
    'hull',
    'legs/whole',
    'point',
    'nothing',
  ]);
});

void test('composeSkin of bruised alone shows only its thigh and nothing else, since there is no fallback to the default skin', () => {
  assert.deepEqual(miniShows(composeSkin(mini, ['bruised'])), [
    'legs/thigh-bruised',
    'nothing',
    'nothing',
    'nothing',
    'nothing',
  ]);
});

void test('skinAttachment gives null for a hidden slot (-1) and for an index past the last attachment, and the skin keeps its own copy of the layers', () => {
  const layers = ['default'];
  const skin = composeSkin(mini, layers);
  layers.push('bruised');
  assert.deepEqual(
    [
      skinAttachment(mini, skin, slotAt(mini, 'leg'), -1),
      skinAttachment(mini, skin, slotAt(mini, 'leg'), mini.attachments.length),
      skin.layers,
      skin.rig,
      skin.attachments.length,
    ],
    [null, null, ['default'], 'mini', 3 * 4],
  );
});

void test('composeSkin of the pony default skin holds every head it swaps to: the plain head, the offended one and the six faces', () => {
  const pony = compiled(PONY);
  const skin = composeSkin(pony, ['default']);
  const head = slotAt(pony, 'head');
  const frames = [
    'head',
    'offended-head',
    'face:wail',
    'face:grin',
    'face:shades',
    'face:skull',
    'face:spring',
    'face:singed',
  ].map((name) => {
    const a = skinAttachment(pony, skin, head, attachmentAt(pony, name));
    return a !== null && 'frame' in a ? a.frame : 'nothing';
  });
  assert.deepEqual(frames, [
    'sprites/head',
    'sprites/offended-head',
    'faces/wail',
    'faces/grin',
    'faces/shades',
    'faces/skull',
    'faces/spring',
    'faces/singed',
  ]);
});

void test('composeSkin and skinAttachment refuse no layers, a misspelt skin, a name only the prototype has and a skin of another rig, each as a RangeError', () => {
  const arm = compiled(ARM);
  const skin = composeSkin(mini, ['default']);
  assert.deepEqual(
    [
      refusal(() => composeSkin(mini, [])),
      refusal(() => composeSkin(mini, ['default', 'bruized'])),
      refusal(() => composeSkin(mini, ['toString'])),
      refusal(() => skinAttachment(arm, skin, 0, 0)),
    ],
    [
      "composeSkin got no layers for rig 'mini': list its skins bottom first, as ['default'].",
      "Rig 'mini' has no skin 'bruized': did you mean 'bruised'?",
      "Rig 'mini' has no skin 'toString': use one of 'default', 'bruised'.",
      "A skin of rig 'mini' was asked for an attachment of rig 'arm': compose the skin from the rig that draws it.",
    ],
  );
});
