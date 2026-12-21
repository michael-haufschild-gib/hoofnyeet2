import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import { Graphics, type Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Player } from '../../players/player';
import { Cameo, gesture, remnant, stagePin } from './cameo';

/** The gravy boat gets a dachshund stuck in its throat. The dog escapes through the hat. */
export function longLunch(rig: Container, art: FuryArt) {
  const beak = stagePin(rig, 'squawk');
  const dog = new Cameo(beak, art, 'dachshund');
  const { spray } = dog;
  const tail = stagePin(dog.body, 'tail');
  beak.setChildIndex(dog.layer, 0);
  const escape = remnant(
    stagePin(rig, 'hat'),
    'hot dog',
    art.cutout('ta-da', 1),
    76,
    -19,
    -27,
  );
  spray.toss(
    art.cutout('ta-da', 0),
    'links',
    0.627,
    0.32,
    104,
    -59,
    -236,
    388,
    7,
  );
  spray.toss(
    art.cutout('ta-da', 3),
    'wag',
    0.58,
    0.33,
    58,
    -88,
    -117,
    372,
    -10,
  );
  spray.toss(
    art.cutout('ta-da', 2),
    'paw',
    0.639,
    0.301,
    49,
    -104,
    -319,
    408,
    4,
  );
  return dog.play(
    0.583,
    (p) => {
      const tug = gesture(p, MARK.turkey.tug, 0.432);
      const bite = gesture(p, 0.429, 0.591);
      const reach = 1.08 + 0.58 * tug - 1.63 * bite;
      dog.grip(tail, 0, -8);
      dog.pose(
        -26,
        -52,
        reach,
        1.11 - 0.27 * tug - 0.69 * bite,
        -0.17 - 0.29 * tug + 0.12 * Math.sin(24 * p),
      );
      spray.update(p, -36, -53);
    },
    (p, seconds) => {
      escape.visible = p >= 0.599;
      escape.y =
        -12 - 33 * gesture(p, 0.599, 0.719) + 5 * Math.sin(17 * seconds);
      escape.rotation = -0.18 + 0.31 * Math.sin(12 * seconds);
    },
  );
}

/** One obstructed nostril. The skull and skirt come back out. A finger stays behind. */
export function fossilFuel(rig: Container, art: FuryArt) {
  const nose = stagePin(rig, 'snout');
  const dancer = new Cameo(nose, art, 'balletLeg');
  const { spray } = dancer;
  const shoe = stagePin(dancer.body, 'toe');
  const lastWord = remnant(
    nose,
    'last word',
    art.cutout('devilled', 7),
    55,
    -79,
    -4,
  );
  lastWord.anchor.set(0.5, 0.86);
  const sneeze = MARK.boar.sneeze;
  spray.toss(
    art.cutout('devilled', 6),
    'dancer skull',
    sneeze,
    0.37,
    89,
    -106,
    -478,
    449,
    -9,
  );
  spray.toss(
    art.cutout('devilled', 4),
    'petticoat',
    sneeze + 0.012,
    0.28,
    98,
    -99,
    -244,
    337,
    10,
  );
  spray.toss(
    art.cutout('devilled', 5),
    'slipper',
    sneeze + 0.019,
    0.335,
    66,
    -56,
    -354,
    482,
    -7,
  );
  for (let i = 0; i < 5; i++) {
    spray.toss(
      art.common('carnage/droplet'),
      'snot',
      sneeze + 0.006 * i,
      0.216,
      23 + i * 3,
      -126 + i * 11,
      -365 + 77 * i,
      197,
      4 * i,
    );
  }
  return dancer.play(
    0.545,
    (p) => {
      const trip = gesture(p, 0.273, 0.435);
      const inhale = gesture(p, 0.372, 0.55);
      dancer.grip(shoe, 0, 33);
      dancer.pose(
        -81 + 9 * inhale,
        6,
        -1.1 + 0.96 * inhale,
        1.13 + 0.19 * trip - 1.23 * inhale,
        -1.08 + 0.24 * trip + 0.61 * inhale,
      );
      spray.update(p, -88, 2);
    },
    (p, seconds) => {
      lastWord.visible = p >= sneeze;
      lastWord.rotation =
        -1.04 +
        0.16 * Math.sin(seconds * 18) +
        1.54 * (1 - gesture(p, sneeze, 0.715));
    },
  );
}

/** The sustained note reaches the victim. Later calls barely pass the outstretched hand. @hot */
function sing(
  wave: Graphics,
  i: number,
  open: boolean,
  p: number,
  seconds: number,
) {
  const solo = p < 1;
  const step = solo
    ? (p - 0.391 - i * 0.044) / 0.201
    : (seconds * 3.6 + i / 3) % 1;
  wave.visible = open && step > 0 && step < 1;
  if (!wave.visible) return;
  const reach = solo ? 1.53 : 0.61;
  wave.scale.set(0.42 + reach * step, 0.45 + 0.67 * step);
  wave.alpha = (solo ? 1 : 0.76) * (1 - gesture(step, 0.52, 1));
}

function soundWaves(pin: Container) {
  const open = stagePin(pin, '3');
  const waves: Graphics[] = [];
  for (let i = 0; i < 3; i++) {
    const wave = new Graphics()
      .arc(0, 0, 63, -0.82, 0.82)
      .stroke({ width: 10, color: 0x68152c, cap: 'round' })
      .arc(0, 0, 63, -0.82, 0.82)
      .stroke({ width: 5, color: 0xfff572, cap: 'round' });
    wave.label = 'vibrato';
    const context = wave.context;
    wave.once('destroyed', () => context.destroy());
    wave.position.set(31, -8);
    waves.push(wave);
    pin.addChild(wave);
  }
  return (p: number, seconds: number) => {
    for (let i = 0; i < waves.length; i++) {
      const wave = waves[i];
      if (!wave) continue;
      sing(wave, i, open.visible, p, seconds);
    }
  };
}

/** A high C strips the maestro to the bone. His skeleton keeps conducting. */
export function highNote(rig: Container, art: FuryArt) {
  const face = stagePin(rig, 'face');
  const ram = new Cameo(face, art, 'ramMaestro');
  const { layer, spray } = ram;
  const bones = new Player('skeleton', art);
  bones.view.label = 'bare bones';
  layer.addChild(bones.view);
  const baton = remnant(
    stagePin(bones.view, 'knee'),
    'baton',
    art.cutout('bravo', 6),
    57,
    -2,
    37,
  );
  const peel = MARK.diva.peel;
  spray.toss(
    art.cutout('bravo', 4),
    'fleece',
    peel,
    0.239,
    87,
    64,
    -87,
    451,
    9,
  );
  spray.toss(
    art.cutout('bravo', 5),
    'ram',
    peel + 0.005,
    0.312,
    67,
    -39,
    -426,
    507,
    5,
  );
  spray.toss(art.cutout('bravo', 7), 'foot', peel, 0.222, 53, 66, 19, 264, 8);
  return ram.play(
    peel,
    (p) => {
      const note = gesture(p, 0.398, 0.644);
      ram.pose(
        128 + 44 * note,
        31 - 28 * note,
        1.06 - 0.45 * note,
        1.09 + 0.21 * note,
        -0.22 + 0.73 * note,
      );
      const t = gesture(p, peel, 0.873);
      bones.view.visible = p >= peel && p < 0.88;
      if (bones.view.visible) {
        bones.flail(p * 3.19);
        bones.view.position.set(
          154 + 43 * Math.sin(Math.PI * t) - 58 * t,
          -7 - 118 * Math.sin(t * Math.PI) + 184 * t,
        );
        bones.view.scale.set(-0.98, 1);
        bones.view.rotation = t * 6.6 + 0.31;
        bones.view.alpha = 1 - gesture(t, 0.68, 1);
        baton.visible = true;
        baton.rotation = -0.41 + 1.31 * Math.sin(p * 44);
      }
      spray.update(p, 148, 4);
    },
    soundWaves(face),
  );
}
