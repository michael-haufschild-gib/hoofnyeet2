import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Cameo, gesture, remnant, stagePin } from '../first/cameo';
import { midnightProp, midnightSpray } from './spray';

/** A bodybuilder tries thumb wrestling. A wet pop, a shoal of guppies and one triumphant arm. */
export function fingerFood(rig: Container, art: FuryArt) {
  const thumb = stagePin(rig, 'thumb');
  const guest = new Cameo(stagePin(rig, 'glove'), art, 'flexPig');
  const { spray } = guest;
  const grip = { x: 0, y: 0 };
  const arm = remnant(thumb, 'last curl', art.cutout('paddock', 11), 55, 2, 79);
  arm.anchor.set(0.19, 0.81);
  const guppy = midnightProp(art, 'codfish');
  for (let i = 0; i < 3; i++) {
    spray.toss(
      guppy,
      'guppy',
      MARK.codfish.guppy + 0.022 * i,
      0.331,
      51 - i * 5,
      -56 + 68 * i,
      -604 + i * 61,
      332,
      -2 + i * 2,
    );
  }
  spray.toss(
    art.cutout('paddock', 10),
    'ham hock',
    0.526,
    0.289,
    43,
    142,
    -344,
    390,
    8,
  );
  spray.toss(
    art.common('carnage/skin'),
    'rind',
    0.54,
    0.287,
    42,
    -103,
    -328,
    394,
    -7,
  );
  midnightSpray(spray, art, MARK.codfish.guppy, -1.39, 236);
  return guest.play(
    0.567,
    (p) => {
      const brace = gesture(p, 0.32, 0.417);
      const crush = gesture(p, 0.443, 0.491);
      grip.x = 0;
      grip.y = 71;
      guest.layer.toLocal(grip, thumb, grip);
      const burst = gesture(p, 0.525, 0.569);
      guest.pose(
        -98 - 3 * brace + 11 * crush,
        grip.y + 62 - 43 * crush,
        -0.93 - 0.34 * crush + 1.24 * burst,
        1.05 - 0.71 * crush - 0.31 * burst,
        0.14 * Math.sin(32 * p) - 0.15 * brace,
      );
      spray.update(p, -90, 67);
    },
    (p, seconds) => {
      arm.visible = p >= 0.523;
      arm.rotation = 2.46 + 0.59 * Math.sin(seconds * 17);
    },
  );
}

/** A live egg on a spoon loses its shell to the chef’s tongue. His hat gets a hat. */
export function familyRecipe(rig: Container, art: FuryArt) {
  const spoon = stagePin(rig, 'spoon');
  const egg = new Cameo(spoon, art, 'panicEgg');
  spoon.setChildIndex(egg.layer, 0);
  const cap = stagePin(egg.body, 'cap');
  const hat = remnant(
    stagePin(rig, 'toque'),
    'hatched toque',
    art.cutout('boudoir', 7),
    77,
    9,
    -72,
  );
  const { spray } = egg;
  spray.toss(
    art.cutout('boudoir', 5),
    'yolk eye',
    MARK.chef.yolk,
    0.324,
    39,
    -87,
    -345,
    359,
    -7,
  );
  spray.toss(
    art.cutout('boudoir', 5),
    'other eye',
    0.512,
    0.333,
    40,
    138,
    -403,
    398,
    8,
  );
  spray.toss(
    art.cutout('boudoir', 9),
    'albumen',
    0.523,
    0.321,
    47,
    56,
    -242,
    344,
    5,
  );
  midnightSpray(spray, art, MARK.chef.yolk, -1.65, 209);
  return egg.play(
    0.633,
    (p) => {
      const heave = gesture(p, 0.397, 0.486);
      const crack = gesture(p, 0.464, 0.526);
      const fry = gesture(p, 0.522, 0.636);
      egg.pose(
        -143 - 7 * heave + 9 * fry,
        -35 - 4 * heave + 29 * crack,
        0.96 + 0.17 * crack - 1.05 * fry,
        0.94 - 0.61 * crack - 0.3 * fry,
        0.11 * Math.sin(p * 43) - 0.3 * heave,
      );
      cap.renderable = p < MARK.chef.yolk;
      spray.update(p, -146, -16);
    },
    (p, seconds) => {
      const fall = gesture(p, MARK.chef.yolk, 0.734);
      hat.visible = p >= MARK.chef.yolk;
      egg.loft(hat, fall, -147, -54, 22, -73, 91);
      hat.rotation = 6.07 * fall + 0.11 * Math.cos(seconds * 14);
    },
  );
}
