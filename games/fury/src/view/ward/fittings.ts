import { venueAt } from '../../sim/content/venues';
import type { FuryState } from '../../sim/types/types';
import { shootsHoops } from '../halftime/hogball';
import { type Container, Sprite } from 'pixi.js';
import type { ActorId } from '../../sim/content/roster';
import type { FuryArt } from '../art';

// Pins in the moving slot's own axes. Negative widths put the long ear loop on the far cheek.
type Shape = readonly [
  joint: string,
  pattern: 0 | 1 | 2 | 4 | 5 | 6,
  x: number,
  y: number,
  width: number,
  height: number,
  tilt?: number,
  anchor?: number,
];

type Patient = ActorId | 'hogball' | 'buttercup';
const FIT: Readonly<Partial<Record<Patient, Shape>>> = {
  // Elastic hooks onto the bridle at the back of the short loop.
  buttercup: ['fringe', 1, -4, 8, -46, 34, 0.18, 126 / 144],
  germ: ['lick', 0, 0, 0, 70, 43],
  officer: ['ears', 1, -10, 5, 39, 30, 0.08],
  stamp: ['choppers', 0, 1, 3, 61, 34],
  screaming: ['howl', 5, 0, 6, 59, 51, -0.2],
  alarmed: ['shriek', 6, 9, 6, 45, 37, -0.24],
  judgeEgg: ['wig', 1, -15, 2, 39, 35, 0.14],
  undertaker: ['scream', 1, 11, -5, -38, 34, 0.13],
  tennisDoc: ['specs', 1, -13, -1, 35, 26, 0.08],
  cabinet: ['drawer', 0, 6, 5, 54, 33, -0.1],
  copier: ['jaws', 0, 14, 1, 86, 49, -0.05],
  honcho: ['beak', 1, -25, -25, 55, 43, -0.19],
  airliner: ['cockpit', 4, -9, 11, 39, 24, -0.1],
  overEasy: ['yolk', 6, -2, 9, 46, 32],
  hamper: ['glare', 0, 0, 16, 57, 32],
  portraitist: ['beak', 1, -15, -2, 43, 36, 0.12],
  bigToe: ['nail', 1, -10, -13, 58, 46, 0.07],
  icedHam: ['snout', 1, -6, 12, 63, 43, 0.06],
  stBernard: ['muzzle', 2, -29, 4, 45, 32, 0.17],
  gloveYeti: ['cheeks', 1, -11, 11, 43, 30, 0.05],
  tnt: ['crate', 0, -4, 6, 61, 47, 0.08],
  smooch: ['kiss', 6, -6, -6, 37, 25],
  rescue: ['cab', 0, -26, 18, 47, 28, 0.1],
  stork: ['courier', 2, 26, -14, -47, 24, 0.06],
  piggy: ['bank', 1, -28, 11, 44, 32, 0.07],
  braces: ['nose', 6, -7, 12, 82, 44],
  frenchie: ['nose', 0, -3, 10, 77, 44],
  pulletPin: ['face', 0, 0, 12, 46, 25],
  gutterBall: ['panic', 1, -3, 11, 52, 31],
  biggles: ['bank', 1, -19, 11, 64, 47, 0.07],
  brunnhilde: ['bank', 6, -23, 10, 52, 41, 0.13],
  hogball: ['snout', 0, -7, 12, 49, 34, 0.12],
  frostbite: ['ice', 1, -8, 4, 127, 82, 0.03],
  popcorn: ['tongue', 5, 7, 6, 111, 90, -0.04],
  goose: ['snob', 2, -12, -17, 45, 25, 0.05],

  // Overtime changes the day's visitors, including the passengers.
  poultrygeist: ['head', 2, -9, -3, 39, 34],
  looseHalo: ['gold', 6, -1, 19, 50, 30, -0.15],
  nursePin: ['jaw', 1, -5, 3, 50, 34],
  babyPin: ['face', 6, 0, 13, 47, 37],
  pigeonPost: ['head', 1, -8, -3, 48, 35],
  eggParcel: ['rooster', 2, -7, 7, 44, 29],
  fossilLeg: ['grin', 1, 1, 11, 50, 39],
  grannyLeg: ['teeth', 6, -4, -4, 51, 35],
  yolkPorter: ['face', 0, -4, 13, 50, 35],
  spareShell: ['shell', 5, -1, -22, 60, 36],
  enemaSponge: ['squint', 0, 0, 15, 51, 29],
  goosePump: ['bill', 5, -9, -6, 45, 34, -0.21],
  fever: ['mercury', 1, -4, 16, 43, 29, -0.17],
  midwife: ['pig', 1, -12, 10, 42, 33],
  looseWig: ['duck', 0, 0, 13, 44, 33],
  stuffedHen: ['head', 1, -11, -2, 42, 30],
  stuffedDuck: ['head', 1, -8, 0, 44, 34],
  syrupBandit: ['head', 5, -4, -5, 46, 31],
  falsePancake: ['bite', 0, -11, 7, 77, 37],
  springChicken: ['beak', 2, -8, -5, 40, 30],
  bareEgg: ['bum', 0, 0, 1, 54, 35],
};

/** The top seam stays put. A breath inflates the pleats and a blow snaps them out and back. */
export class FaceCover extends Sprite {
  private readonly widthFactor: number;
  private readonly heightFactor: number;
  private readonly tilt: number;

  constructor(art: FuryArt, shape: Shape) {
    const [, pattern, x, y, width, height, tilt = 0, anchor = 0.5] = shape;
    super({ texture: art.cutout('spacing', pattern), label: 'ward mask' });
    this.anchor.set(anchor, 0.28);
    this.position.set(x, y - height * 0.22);
    this.widthFactor = width / 144;
    this.heightFactor = height / 144;
    this.tilt = tilt;
    this.breathe(0, 1);
  }

  /** A held blow freezes the actor, but the pleats still collapse and rebound. @hot */
  fold(recovery: number) {
    const push = 1 - recovery;
    const snap = Math.sin(Math.PI * recovery);
    this.rotation = this.tilt + 0.13 * snap;
    this.scale.set(
      this.widthFactor * (1 + 0.18 * push),
      this.heightFactor * (1 - 0.44 * push + 0.19 * snap),
    );
  }

  /** Recoil is the time since the last real impact, never a beat phase. @hot */
  breathe(time: number, recoil: number, give = 1) {
    const air = give * Math.sin(5.87 * time);
    const snap =
      recoil >= 0 && recoil < 0.43
        ? give * Math.sin(34 * recoil) * (1 - recoil / 0.43)
        : 0;
    this.rotation = this.tilt + 0.16 * snap;
    this.scale.set(
      this.widthFactor * (1 + 0.027 * air + 0.08 * snap),
      this.heightFactor * (1 + 0.107 * air + 0.29 * snap),
    );
  }
}

/** A loaded round keeps its original cloth when changing hands. */
export function wearMask(art: FuryArt, body: Container, who: Patient) {
  const shape = FIT[who];
  if (!shape) return;
  const joint = body.getChildByLabel(shape[0], true);
  if (!joint) return;
  const current = joint.getChildByLabel('ward mask');
  if (current instanceof FaceCover) return current;
  return joint.addChild(new FaceCover(art, shape));
}

/** Fit both faces of a two-headed costume on the quarantine stop. */
export function dressPatient(
  s: FuryState,
  actor: ActorId,
  art: FuryArt,
  body: Container,
) {
  if (venueAt(s.route, s.stop).level !== 16) return;
  const who = shootsHoops(s.stop, actor) ? 'hogball' : actor;
  if (who === 'frostbite') wearMask(art, body, 'goose');
  if (who === 'popcorn') wearMask(art, body, 'smooch');
  return wearMask(art, body, who);
}
