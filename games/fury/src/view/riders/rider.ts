import { Container, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { riderPage } from '../players/program';

type Team = ReturnType<typeof riderPage>;
// Shoulder coordinates in each painted arm cell and the resting angle of that prop.
type Grip = readonly [x: number, y: number, angle: number];
const GRIPS: Record<Team, readonly [Grip, Grip, Grip]> = {
  bailiffs: [
    [87, 116, 1.57],
    [90, 45, -1.9],
    [95, 116, 2.2],
  ],
  probate: [
    [98, 108, 2.38],
    [87, 119, 2.14],
    [105, 112, 2.08],
  ],
  eggheads: [
    [30, 93, 0.47],
    [26, 56, 0.92],
    [58, 119, 1.45],
  ],
};

// Front pair first. Each later seat straddles earlier ones, so lifting the
// last passenger off never leaves anyone standing on air.
const SEATS = [
  // Seat, costume offset, horizontal kick and lift.
  [0, 0, 0, 300, 308],
  [0.505, 0.087, 1, 641, 165],
  [0.3, -0.58, 2, 492, 470],
  [-0.26, -0.65, 1, 113, 530],
  [0.89, -0.37, 0, 748, 375],
  [0.26, -1.17, 0, 346, 640],
] as const;
// Jacket coordinates are relative to the centre of each 144 px cell.
const SLEEVE = { x: 44, y: -17 };
const GRAVITY = 2030;
const BOUNCE = 0.19;

/** The moving seat and common forces felt by the pile on this frame. */
export interface Saddle {
  x: number;
  y: number;
  side: Side;
  scale: number;
  spacing: number;
  lean: number;
  sin: number;
  cos: number;
  windup: number;
  distance: number;
  crush: number;
  recoil: number;
  alpha: number;
}

/** One three-part puppet. A launch carries its current pose into the tumble. */
export class Rider {
  readonly view = new Container({ label: 'rider' });
  private readonly body = new Sprite({ anchor: 0.5 });
  private readonly arm = new Sprite();
  private readonly head = new Sprite();
  private mask?: Sprite;
  private readonly streak = new Sprite(Texture.WHITE);
  private scowl: Texture = Texture.EMPTY;
  private scream: Texture = Texture.EMPTY;
  private grip = 0;
  private phase = 0;
  private seat = 0;
  private neck = 0;
  private readonly collar = { x: 0, y: 0 };
  private rock = 0;
  private width = 0;
  private height = 0;
  private jointX = 0;
  private jointY = 0;
  private start = 0;
  private x = 0;
  private y = 0;
  private turn = 0;
  private shoulder = 0;
  private speed = 0;
  private lift = 0;
  private spin = 0;
  private land = 0;
  private scale = 1;
  private side: Side = 1;
  private loose: 'arm' | 'head' | 'none' = 'none';

  constructor() {
    this.body.scale.set(66 / 144);
    this.head.scale.set(73 / 144);
    this.arm.scale.set(58 / 144);
    this.streak.anchor.set(1, 0.5);
    this.view.addChild(this.streak, this.body, this.arm, this.head);
  }

  dress(
    art: FuryArt,
    page: Team,
    uid: number,
    seat: number,
    lane: number,
    covered = false,
  ) {
    const row = (uid + (SEATS[seat] ?? SEATS[0])[2]) % 3;
    const [x, y, angle] = GRIPS[page][row] ?? GRIPS[page][0];
    this.body.texture = art.cutout(page, 4 * row);
    this.scowl = art.cutout(page, 4 * row + 1);
    this.arm.texture = art.cutout(page, 4 * row + 2);
    this.scream = art.cutout(page, 4 * row + 3);
    this.arm.anchor.set(x / 144, y / 144);
    this.grip = angle;
    this.head.anchor.set(page === 'probate' && row === 0 ? 0.42 : 0.55, 0.75);
    if (covered) this.cover(art, page, row);
    else if (this.mask) {
      this.mask.destroy();
      this.mask = undefined;
    }
    this.phase = uid * 2.4 + seat * 2.1;
    this.seat = seat;
    this.streak.visible = false;
    // Even the top of the heap has to stay behind a fresh attacker.
    this.view.zIndex = -0.72 + lane * 0.012 - seat * 0.006;
  }

  private cover(art: FuryArt, page: Team, row: number) {
    const mask = (this.mask ??= this.view.addChild(
      new Sprite({ label: 'rider mask' }),
    ));
    mask.texture = art.cutout('spacing', row === 1 ? 6 : 1);
    if (page === 'probate' && row === 2) mask.anchor.set(0.67, 0.43);
    else if (page === 'bailiffs' && row === 1) mask.anchor.set(0.94, 0.81);
    else mask.anchor.set(0.78, 0.58);
    mask.setSize(45, 31);
  }

  /** The loops stay on a severed head through its independent spin. @hot */
  private loop() {
    if (!this.mask) return;
    this.mask.position.copyFrom(this.head.position);
    this.mask.rotation = this.head.rotation;
  }

  /** Both seams ride the same coat until a hard kick pulls one loose. @hot */
  private fit() {
    const { body } = this;
    body.updateLocalTransform();
    body.localTransform.apply(SLEEVE, this.arm.position);
    body.localTransform.apply(this.collar, this.head.position);
  }

  /** Elbows come up in sequence. The screaming faces follow when the hoof gets close. @hot */
  hang(s: Saddle, time: number) {
    const [across, up] = SEATS[this.seat] ?? SEATS[0];
    const phase = time * (12 + this.seat * 0.75) + this.phase;
    const pull = Math.sin(phase);
    const brace = Math.cos(phase);
    const fear = ease.smoothstep((191 - 8 * this.seat - s.distance) / 39);
    const shock = Math.max(s.crush, s.recoil);
    const lurch = 0.63 * shock + 0.3 * fear - 0.25 * s.windup;
    const dx =
      s.side * (across * s.spacing + 0.03 * pull + lurch * (0.12 - up * 0.14));
    const dy = up - 0.31 + 0.044 * brace + 0.11 * shock;
    const { view, arm, head, body } = this;
    view.visible = true;
    view.position.set(
      s.x + 100 * s.scale * (s.cos * dx - s.sin * dy),
      s.y + 100 * s.scale * (s.sin * dx + s.cos * dy),
    );
    view.scale.set(
      s.side * s.scale * (1 - 0.29 * s.crush),
      s.scale * (1 + 0.17 * s.crush),
    );
    view.rotation = s.lean + s.side * (0.14 * pull + lurch * 0.55);
    view.alpha = s.alpha;
    this.scale = s.scale;
    body.position.set(0, 11 + 2 * pull);
    body.rotation = -0.18 * brace - lurch * 0.43;
    arm.rotation = this.grip + 0.38 * brace - 0.95 * s.windup + 1.1 * shock;
    head.texture = fear + shock > 0.31 ? this.scream : this.scowl;
    this.collar.x = -8 + 4 * brace + 6 * shock;
    this.collar.y = -46 - 4 * fear;
    this.fit();
    head.rotation = 0.17 * brace - 0.17 * s.windup + 0.36 * fear + 0.43 * shock;
    this.loop();
  }

  /** Each seat has its own lane in the fan of flying bodies. */
  launch(side: Side, time: number, hard: boolean) {
    const { view, seat } = this;
    this.start = time;
    this.x = view.x;
    this.y = view.y;
    this.turn = view.rotation;
    this.shoulder = this.arm.rotation;
    this.width = Math.abs(view.scale.x);
    this.height = view.scale.y;
    this.rock = this.body.rotation;
    this.neck = this.head.rotation;
    this.side = side;
    const fan = SEATS[seat] ?? SEATS[0];
    const force = hard ? 1 : 0.78;
    this.speed = force * fan[3] + 22 * Math.cos(this.phase);
    this.lift = force * fan[4] + 28 * Math.sin(this.phase);
    this.spin = (seat % 2 === 0 ? 1 : -1) * (9 + seat * 1.36);
    this.land =
      (this.lift +
        Math.sqrt(
          this.lift * this.lift + 2 * GRAVITY * Math.max(0, -18 - this.y),
        )) /
      GRAVITY;
    this.loose = hard ? (seat % 2 === 0 ? 'head' : 'arm') : 'none';
    const joint = this.loose === 'arm' ? this.arm : this.head;
    const c = Math.cos(side * view.rotation),
      s = Math.sin(side * view.rotation);
    this.jointX = joint.x * c - joint.y * s;
    this.jointY = joint.y * c + joint.x * s;
    this.head.texture = this.scream;
    this.streak.tint = hard && seat % 2 === 0 ? 0xffde23 : 0xff5229;
    view.zIndex = -0.4;
    view.alpha = 1;
  }

  /** A hard blow tears the prop or head loose. Counter-rotate its flight out of the body's spin. @hot */
  private flail(t: number, twist: number, roll: number) {
    const { body, head, arm } = this;
    const kick = ease.outCubic(t / 0.095);
    arm.rotation = this.shoulder + kick * (1.15 + Math.sin(24 * t) * 0.94);
    head.rotation = this.neck * (1 - kick) + kick * 0.52 * Math.cos(27 * t);
    body.rotation = this.rock * (1 - kick) + kick * 0.48 * Math.sin(19 * t);
    this.fit();
    if (this.loose === 'none') return;
    const limb = this.loose === 'head' ? head : arm;
    const dx = this.jointX + (this.loose === 'head' ? -118 * t : 192 * t);
    const dy = this.jointY - Math.min(124, t * 357);
    const cos = Math.cos(roll),
      sin = Math.sin(roll);
    limb.position.set(dx * cos + dy * sin, dy * cos - dx * sin);
    limb.rotation -= twist * 1.72;
  }

  /** One short velocity stripe stays lined up with the trajectory, even as the rider spins. @hot */
  private trail(t: number, roll: number) {
    const { streak } = this;
    streak.visible = t < 0.18;
    if (!streak.visible) return;
    const fade = 1 - t / 0.18;
    streak.rotation =
      Math.atan2(0.5 * GRAVITY * t - this.lift, this.speed) - roll;
    streak.scale.set(
      Math.min(167, t * 1580) / streak.texture.width,
      (15 * fade) / streak.texture.height,
    );
    streak.alpha = 0.85 * fade;
  }

  /** Ballistic path, one crumpled landing, then offstage, all sampled from the release clock. @hot */
  tumble(time: number, span: number) {
    const t = Math.max(0, time - this.start);
    const after = Math.max(0, t - this.land);
    const x = this.x + this.side * this.speed * (t - after * 0.54);
    if (after >= BOUNCE || Math.abs(x) > span + 112) return false;
    const u = after / BOUNCE;
    const y =
      after > 0
        ? -18 - 92 * u * (1 - u)
        : this.y - this.lift * t + 0.5 * GRAVITY * t * t;
    const squash = Math.max(0, 1 - Math.abs(t - this.land) / 0.046);
    const twist = this.spin * (t - after * 0.6);
    const { view, side, scale } = this;
    view.position.set(x, y);
    view.alpha = 1 - u * u;
    const snap = ease.outCubic(t / 0.052);
    view.scale.set(
      side * (this.width * (1 - snap) + snap * scale) * (1 + squash * 0.23),
      (this.height * (1 - snap) + snap * scale) * (1 - squash * 0.36),
    );
    view.rotation = this.turn + side * twist;
    this.trail(t, side * view.rotation);
    this.flail(t, twist, side * view.rotation);
    this.loop();
    return true;
  }
}
