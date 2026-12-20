import { Container, Sprite, type Texture } from 'pixi.js';
import { Atlas } from '../../../../../packages/render/src/index';
import { ease, type Tier } from '../../../../../packages/core/src/index';

const PARTS = [
  ['ivories', { x: 0, y: 0, w: 160, h: 88 }],
  ['mare', { x: 160, y: 0, w: 88, h: 72 }],
  ['fore', { x: 0, y: 88, w: 64, h: 56 }],
  ['hind', { x: 64, y: 88, w: 88, h: 56 }],
  ['saddle', { x: 252, y: 0, w: 160, h: 88 }],
  ['ram', { x: 412, y: 0, w: 88, h: 72 }],
  ['cloven', { x: 252, y: 88, w: 64, h: 56 }],
  ['haunch', { x: 316, y: 88, w: 88, h: 56 }],
  ['piano', { x: 504, y: 0, w: 144, h: 128 }],
  ['panel', { x: 648, y: 0, w: 120, h: 128 }],
  ['mane', { x: 0, y: 144, w: 108, h: 132 }],
  ['tail', { x: 108, y: 144, w: 108, h: 132 }],
  ['horns', { x: 216, y: 144, w: 108, h: 132 }],
  ['fleece', { x: 324, y: 144, w: 108, h: 132 }],
  ['gondola', { x: 436, y: 144, w: 28, h: 34 }],
  ['pole', { x: 474, y: 144, w: 11, h: 75 }],
  ['bracket', { x: 495, y: 144, w: 32, h: 45 }],
  ['wheel', { x: 544, y: 144, w: 212, h: 212 }],
  ['supports', { x: 0, y: 276, w: 150, h: 108 }],
  ['tent', { x: 160, y: 276, w: 186, h: 92 }],
] as const;
type Parts = Atlas<(typeof PARTS)[number][0]>;
const TAU = 2 * Math.PI;
const PERSPECTIVE = 0.17;
const FORESHORTEN = Math.sqrt(1 - PERSPECTIVE * PERSPECTIVE);
const SHARPS = [
  ['C#4', 813],
  ['D#4', 835],
  ['F#4', 856],
  ['G#4', 900],
  ['A#4', 929],
  ['C#5', 958],
  ['D#5', 1008],
  ['F#5', 1038],
] as const;
const SEATS = [
  'mare',
  'ram',
  'piano',
  'mare',
  'ram',
  'mare',
  'piano',
  'ram',
] as const;
type Seat = (typeof SEATS)[number];
const GLAZE = { mare: 0xf9dacf, ram: 0xeac9b8, piano: 0xffe1d1 };

function pivot(texture: Texture, x: number, y: number, left = 0, top = 0) {
  const part = new Sprite(texture);
  part.label = texture.label ?? 'hinge';
  part.pivot.set(x - left, y - top);
  part.position.set(x, y);
  return part;
}

/** Each wooden leg pair and the neck pivot around the brass studs of the profile. */
class Carving {
  readonly view = new Container({ label: 'carving' });
  private readonly profile = new Container({ label: 'profile' });
  private readonly head: Sprite;
  private readonly fore: Sprite;
  private readonly hind: Sprite;
  private readonly turn: Sprite;
  private readonly front: Texture;
  private readonly back: Texture;

  constructor(parts: Parts, seat: 'mare' | 'ram') {
    const mare = seat === 'mare';
    this.front = parts.frame(mare ? 'mane' : 'horns');
    this.back = parts.frame(mare ? 'tail' : 'fleece');
    this.turn = new Sprite(this.front);
    this.turn.label = 'end view';
    this.turn.anchor.set(0.5);
    this.head = pivot(parts.frame(seat), 40, mare ? 55 : 51);
    this.fore = pivot(
      parts.frame(mare ? 'fore' : 'cloven'),
      mare ? 40 : 52,
      mare ? 71 : 66,
      3,
      58,
    );
    this.hind = pivot(
      parts.frame(mare ? 'hind' : 'haunch'),
      114,
      mare ? 77 : 70,
      72,
      58,
    );
    const torso = new Sprite(parts.frame(mare ? 'ivories' : 'saddle'));
    this.profile.pivot.set(80, 56);
    this.profile.addChild(this.hind, torso, this.fore, this.head);
    this.view.addChild(this.profile, this.turn);
  }

  /** The horse faces the viewer at the right rim and shows its tail at the left rim. */
  crank(across: number, along: number, lift: number, stride: number) {
    const side = Math.abs(across);
    // Keep one face solid as the other turns into view under the canopy.
    const turn = ease.smoothstep((0.53 - side) / 0.18);
    const yaw = across > 0 ? 1 : -1;
    const facings = along > 0 ? this.back : this.front;
    if (this.turn.texture !== facings) this.turn.texture = facings;
    this.turn.alpha = turn;
    this.turn.scale.set(0.89 * Math.abs(along), 0.88);
    this.turn.x = across * (along > 0 ? 29 : -37);
    this.turn.rotation = 0.055 * along + 0.043 * stride;
    this.profile.alpha = ease.smoothstep((side - 0.2) / 0.15);
    this.profile.scale.x = yaw * (0.18 + 0.82 * side);
    this.profile.rotation = yaw * lift * 0.065;
    this.head.rotation = 0.12 * lift + 0.04 * stride;
    this.fore.rotation = 0.25 * stride - 0.13 * lift;
    this.hind.rotation = -0.27 * stride - 0.06 * lift;
  }
}

/** A piano faces radially out. Its two panels always meet along the nearer edge. */
class Upright {
  readonly view = new Container({ label: 'player piano' });
  private readonly front: Sprite;
  private readonly side: Sprite;

  constructor(parts: Parts) {
    this.front = new Sprite(parts.frame('piano'));
    this.side = new Sprite(parts.frame('panel'));
    this.side.label = 'side panel';
    this.front.anchor.set(0.5, 0.975);
    // The upright's painted shoulder spans x54..88 inside a 120px cell.
    this.side.anchor.set(71 / 120, 0.965);
    this.view.addChild(this.front, this.side);
  }

  crank(across: number, along: number, lift: number) {
    const edge = along > 0 ? 1 : -1;
    const depth = along * 0.92;
    this.front.scale.set(across, 1);
    this.front.position.set(-depth * 15, 54);
    this.side.scale.set(depth, 1);
    this.side.position.set(Math.abs(across) * 58 * edge, 54);
    this.view.rotation = lift * 0.026;
  }
}

/** The axle sits just above the middle of the clean plate’s platform. */
class Carriage {
  readonly view = new Container({ label: 'carriage' });
  private readonly pole: Sprite;
  private readonly bracket: Sprite;
  private readonly seat: Carving | Upright;

  constructor(parts: Parts, kind: Seat) {
    this.pole = new Sprite(parts.frame('pole'));
    this.pole.label = 'brass rod';
    this.pole.anchor.set(0.38, 0);
    this.bracket = new Sprite(parts.frame('bracket'));
    this.bracket.anchor.set(0.5);
    this.seat =
      kind === 'piano' ? new Upright(parts) : new Carving(parts, kind);
    this.view.tint = GLAZE[kind];
    this.view.addChild(this.pole, this.bracket, this.seat.view);
  }

  /** Perspective from the footlights. The seats can only trade depth at half-seat intervals. @hot */
  place(angle: number, phase: number, floor: number) {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const distance = 1 / (1 - PERSPECTIVE * cos);
    const along = sin * FORESHORTEN * distance;
    const across = (cos - PERSPECTIVE) * distance;
    const top = 428 - 42 * cos * distance;
    this.view.position.set(944 - 241 * along, top);
    const lift = Math.sin(phase);
    const scale = Math.min(0.87 * distance, (floor - top - 4) / 188);
    const drop = floor - top - scale * (93 + lift * 18);
    this.pole.scale.set(0.95 * distance, (drop + 4) / 75);
    this.bracket.scale.set(0.36 * distance);
    this.seat.view.y = drop;
    this.seat.view.scale.set(scale);
    this.seat.crank(across, along, lift, Math.cos(phase));
  }
}

const BUCKETS = 14;

/** The far wheel's oblique plane turns around the axle. Its cars hang vertically on their pins. */
class FerrisWheel {
  readonly view = new Container({ label: 'Ferris wheel' });
  private readonly legs: Sprite;
  private readonly rim: Sprite;
  private readonly cars: Sprite[] = [];

  constructor(parts: Parts) {
    this.legs = new Sprite(parts.frame('supports'));
    this.legs.anchor.set(0.5, 0.13);
    const oval = new Container();
    oval.scale.x = 0.88;
    this.rim = new Sprite(parts.frame('wheel'));
    this.rim.anchor.set(0.5);
    this.rim.label = 'rim';
    this.rim.scale.set(200 / 212);
    oval.addChild(this.rim);
    this.view.addChild(this.legs, oval);
    for (let i = 0; i < BUCKETS; i++) {
      const car = new Sprite(parts.frame('gondola'));
      car.label = 'bucket';
      car.anchor.set(0.5, 0.16);
      car.scale.set(0.8);
      this.cars.push(this.view.addChild(car));
    }
  }

  /** The bottom bucket clears the lane on low crops. @hot */
  frame(t: number, limit: number) {
    const size = Math.min(1, (limit - 375) / 225);
    this.view.scale.set(size);
    this.view.position.set(1333, 375 + size * 101);
    this.legs.scale.y = (603 - this.view.y) / (94 * size);
    const rotation = t * 0.246;
    this.rim.rotation = rotation;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (!car) continue;
      const phase = rotation + (i * TAU) / BUCKETS;
      car.position.set(84.48 * Math.sin(phase), -96 * Math.cos(phase));
      car.rotation =
        0.064 * Math.sin(t * 2.96 + i * 4.71) + 0.03 * Math.sin(phase);
    }
  }
}

/** Carousel, player-piano skirt and distant Ferris wheel in the original painting's coordinates. */
export class CarnivalRide {
  readonly view = new Container({ label: 'midnight organ' });
  private readonly seats: Carriage[];
  private readonly wheel: FerrisWheel;
  private readonly axle: Sprite;
  private readonly keys: { lever: Sprite; phase: number }[] = [];
  private readonly posts = new Container({ label: 'keyboard' });

  constructor(picture: Texture, parts: Texture) {
    const sheet = new Atlas(parts, PARTS);
    const paint = new Atlas(picture, [
      ['axle', { x: 839, y: 425, w: 209, h: 174 }],
    ]);
    const notes = new Atlas(
      picture,
      SHARPS.map(([key, x]) => [key, { x, y: 608, w: 21, h: 33 }] as const),
    );
    this.view.once('destroyed', () => {
      sheet.destroy();
      paint.destroy();
      notes.destroy();
    });
    this.view.scale.set(picture.width / 1536, picture.height / 1024);
    this.wheel = new FerrisWheel(sheet);
    const tents = new Sprite(sheet.frame('tent'));
    tents.position.set(1230, 498);
    const ride = new Container();
    this.axle = new Sprite(paint.frame('axle'));
    this.axle.label = 'pipe organ';
    this.axle.position.set(839, 425);
    this.axle.zIndex = SEATS.length / 2;
    ride.addChild(this.axle);
    this.seats = SEATS.map((kind) => {
      const chair = new Carriage(sheet, kind);
      ride.addChild(chair.view);
      return chair;
    });
    for (const [name, x] of SHARPS) {
      const key = new Sprite(notes.frame(name));
      key.position.set(x, 608);
      // Invert the horizontal projection so the key depresses at wheel contact.
      const xAxis = (944 - (x + 10.5)) / 241;
      const yAxis = Math.sqrt(1 - xAxis * xAxis);
      const phase = Math.asin(
        (FORESHORTEN * xAxis) / (1 + PERSPECTIVE * yAxis),
      );
      this.keys.push({ lever: this.posts.addChild(key), phase });
    }
    this.view.addChild(this.wheel.view, tents, ride, this.posts);
  }

  /** The cylinder will hide the returning carriages as soon as the dissolve finishes. */
  private rotate(angle: number, floor: number, clear: number) {
    const halfSeats = Math.floor((angle * SEATS.length) / Math.PI);
    for (let i = 0; i < this.seats.length; i++) {
      const seat = this.seats[i];
      if (!seat) continue;
      const sector = (halfSeats + i * 2) % (2 * SEATS.length);
      seat.view.zIndex = Math.abs(sector + 0.5 - SEATS.length);
      seat.place(angle + (i * TAU) / SEATS.length, angle * 4 + i * 2.4, floor);
      if (clear < 1 && seat.view.zIndex < SEATS.length / 2) {
        const edge = ease.smoothstep((Math.abs(seat.view.x - 944) - 155) / 60);
        seat.view.alpha = clear + (1 - clear) * edge;
      } else seat.view.alpha = 1;
    }
  }

  /** Keep the drum's silhouette during the dissolve and leave the fighting strip still. @hot */
  frame(seconds: number, tier: Tier, cutoff: number, fadeDuration: number) {
    const limit = cutoff * 1024 - 3;
    this.view.visible = limit >= 480;
    if (!this.view.visible) return;
    this.wheel.frame(seconds, limit);
    const angle = (seconds * TAU) / 12;
    const clear =
      fadeDuration > 0 ? ease.smoothstep((seconds - fadeDuration) * 5) : 1;
    this.axle.visible = seconds >= fadeDuration;
    this.rotate(angle, Math.min(limit, 600), clear);
    this.posts.visible = tier < 2 && limit > 646 && clear > 0;
    if (!this.posts.visible) return;
    for (let i = 0; i < this.keys.length; i++) {
      const key = this.keys[i];
      if (!key) continue;
      const press = Math.max(0, Math.cos((angle - key.phase) * SEATS.length));
      key.lever.scale.y = 1 + press * press * 0.14 * clear;
    }
  }
}
