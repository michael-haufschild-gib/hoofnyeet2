import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { STEP } from '../../sim/tuning';
import { commandShow, type CommandStrike } from '../../sim/types/command';
import type { FootCode, FOOT_STARTS } from '../../sim/types/footwork';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { FootworkContact, type ContactGrid } from './contact';

/** An untrimmed cell or airborne guest, sized to the same local stage. */
export function stuntPicture(
  part: Sprite,
  x: number,
  y: number,
  tall: number,
  rotation = 0,
  across = 1,
) {
  part.visible = tall > 0;
  if (!part.visible) return;
  const scale = tall / Math.max(1, part.texture.height);
  part.position.set(x, y);
  part.scale.set(scale * across, scale);
  part.rotation = rotation;
}

/** The rehearsal flock approaches in the same order as the scheduled attacks. A missed live attack leaves its seat empty. */
export class ScoredGuest {
  private readonly face: Sprite;
  private readonly impact: Graphics;
  private contact = false;
  private rehearsal = false;
  private tick = 0;
  private lane = 0;
  private direction = 1;
  private readonly point = new FootworkContact();
  private height = 0;
  private startX = 0;
  private startY = 0;
  private size = 0;
  private age = 0;
  strike = -1;

  constructor(
    stage: Container,
    seat: number,
    name: string,
    previous?: ScoredGuest,
  ) {
    this.impact = stage.addChild(
      previous
        ? new Graphics({ context: previous.impact.context })
        : new Graphics()
            .star(0, 0, 9, 59, 26)
            .fill(0x341025)
            .star(0, 0, 9, 51, 21)
            .fill(0xff9837)
            .star(0, 0, 9, 39, 15)
            .fill(0xfff0a0),
    );
    this.impact.label = 'contact ' + seat;
    this.face = stage.addChild(new Sprite({ label: name }));
    this.face.anchor.set(0.5);
  }

  /** Vacate borrowed run art before the cast is retired on the next stop. */
  clear() {
    this.contact = false;
    this.face.visible = false;
    this.impact.visible = false;
    this.size = 0;
    this.strike = -1;
    this.face.texture = Texture.EMPTY;
  }

  /** A fixed seat per intended victim keeps a missed attack from shifting a later one. */
  book(strike: number, blow: CommandStrike, index: number, sheep?: Texture) {
    this.strike = strike;
    this.tick = blow.tick;
    this.rehearsal = sheep !== undefined;
    this.contact = this.rehearsal;
    this.direction = blow.side || (index % 2 === 1 ? 1 : -1);
    // Keep the full cutout inside the narrowest 300-unit half, even for four abreast.
    const count = blow.count === 'all' ? 1 : blow.count;
    const across = blow.side ? count : Math.ceil(count / 2);
    this.height = across > 3 ? 54 : 71;
    const gap = across > 3 ? 56 : 76;
    const front = Math.min(
      261 - gap * (across - 1),
      Math.max(97, blow.reach * 0.5),
    );
    const rank = blow.side ? index : Math.floor(index / 2);
    this.lane = this.direction * (front + rank * gap);
    this.face.texture = sheep ?? Texture.EMPTY;
  }

  /** A missing cutout still marks the actual contact without inventing a replacement victim. */
  seat(x: number, y: number, height: number, texture: Texture | undefined) {
    if (this.contact) return false;
    this.contact = true;
    this.point.set(x, y, height);
    this.face.texture = texture ?? Texture.EMPTY;
    return true;
  }

  private approach(width: number, height: number, unit: number) {
    const portrait = width < height;
    const zoom = Math.min(width / (portrait ? 580 : 760), height / 470);
    this.size = (this.height * zoom) / unit;
    this.startX = this.lane;
    this.startY =
      (height * ((portrait ? 0.83 : 0.76) - 0.42) -
        (this.height * 0.5 + 1.5) * zoom) /
      unit;
    if (this.age >= 0) return;
    const walk = ease.linear(-this.age / 52);
    const jump = Math.abs(Math.sin(this.age * 0.19));
    const edge = width / (2 * unit) + this.size;
    const x = this.lane + walk * this.direction * (edge - 86);
    stuntPicture(
      this.face,
      x,
      this.startY - 16 * jump,
      walk === 1 ? 0 : this.size,
      this.direction * jump * 0.13,
      -this.direction,
    );
  }

  /** Sample the precise on-screen contact before the performer takes over. */
  mark(
    tick: number,
    width: number,
    height: number,
    unit: number,
    mirror: number,
    grid?: ContactGrid,
  ) {
    if (!this.contact) return;
    this.age = tick - this.tick;
    if (this.rehearsal) this.approach(width, height, unit);
    else if (this.point.project(width, height, grid)) {
      this.startX = ((this.point.x - width / 2) * mirror) / unit;
      this.startY = (this.point.y - height * 0.42) / unit;
      this.size = this.point.tall / unit;
    }
    const progress = ease.linear(this.age / 22);
    this.impact.visible = this.age >= 0 && progress < 1;
    if (!this.impact.visible) return;
    this.impact.position.set(this.startX, this.startY);
    this.impact.rotation = this.direction * progress * 0.7;
    this.impact.scale.set(
      (0.58 + 0.83 * ease.outQuad(progress)) * Math.min(1.55, this.size / 69),
    );
    this.impact.alpha = 1 - ease.inQuad(progress);
  }

  /** Survivors still took a scheduled hit even though their portrait stays on the battlefield. */
  get struck() {
    return this.contact && this.age >= 0;
  }

  /** A prop can have a face of its own in an empty lane, never on top of an actual guest. */
  get occupied() {
    return this.struck && this.face.texture !== Texture.EMPTY;
  }

  /** Arc straight from the scored contact onto the moving prop. */
  carry(
    x: number,
    y: number,
    tall: number,
    turn: number,
    duration = 30,
    lift = 120,
    across = 1,
  ) {
    if (!this.occupied) return;
    const k = ease.linear(this.age / duration);
    const spin = this.direction * k * 2 * Math.PI;
    stuntPicture(
      this.face,
      this.startX + (x - this.startX) * k,
      this.startY + (y - this.startY) * k - lift * 4 * k * (1 - k),
      this.size + (tall - this.size) * k,
      turn * k + spin,
      -this.direction * (1 + (across - 1) * k),
    );
  }
}

/** One retained scene per command family. Construct props and guest slots in depth order. */
export class ScoredSet {
  readonly stage: Container;
  readonly cast: ScoredGuest[] = [];
  readonly art: FuryArt;
  private readonly family: (typeof FOOT_STARTS)[number];
  drop = 0;
  edge = 0;

  constructor(
    art: FuryArt,
    family: (typeof FOOT_STARTS)[number],
    label: string,
  ) {
    this.stage = new Container({ label });
    this.art = art;
    this.family = family;
  }

  /** Identical marks on independent hinges share one drawing until the family leaves. */
  protected copies(drawing: Graphics, name: string, count: number) {
    return Array.from({ length: count }, (_, index) => {
      const mark =
        index === 0 ? drawing : new Graphics({ context: drawing.context });
      mark.label = name + ' ' + (index + 1);
      return this.stage.addChild(mark);
    });
  }

  /** Full square, centred, with its illustrated margins preserved. */
  protected prop(index: number, name: string, parent = this.stage) {
    const part = parent.addChild(
      new Sprite({
        texture: this.art.stuntProp(this.family, index),
        label: name,
      }),
    );
    part.anchor.set(0.5);
    return part;
  }

  /** Reserve one victim per potential hit, in score order, not order of arrival. */
  protected guest(label = 'guest ' + (this.cast.length + 1)) {
    const who = new ScoredGuest(
      this.stage,
      this.cast.length + 1,
      label,
      this.cast[0],
    );
    this.cast.push(who);
    return who;
  }
}

/** Shared score, transform and borrowed actor lifetime for bounded performances. */
export abstract class ScoredShow<T extends ScoredSet> {
  readonly view: Container;
  protected readonly set: T;
  private code: FootCode | null = null;
  private last = 0;
  private mirror = 1;

  constructor(set: T) {
    this.set = set;
    this.view = new Container({ label: set.stage.label, visible: false });
    this.view.addChild(set.stage);
  }

  /** Pose the score at this fractional tick, before the common curtain falls. */
  protected abstract pose(code: FootCode, tick: number): void;
  /** The left-handed score is mirrored exactly once, as it is in live targeting. */
  start(code: FootCode, side: Side, practice = false) {
    this.stop();
    const { ticks, strikes } = commandShow(code);
    this.code = code;
    this.mirror = -side;
    this.last = ticks - 1;
    const flock = practice ? this.set.art.actor('sheep') : undefined;
    let seat = 0;
    for (const [index, blow] of strikes.entries()) {
      if (blow.count === 'all') continue;
      for (let i = 0; i < blow.count; i++)
        this.set.cast[seat++]?.book(index, blow, i, flock);
    }
  }

  /** Contact centres arrive in screen pixels, before the first draw when a strike lands at launch. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    if (!this.code) return;
    for (const who of this.set.cast)
      if (who.strike === strike && who.seat(x, y, tall, texture)) return;
  }

  /** Release all enemy texture references on preemption, exit or travel. */
  stop() {
    this.view.visible = false;
    this.code = null;
    for (const guest of this.set.cast) guest.clear();
    for (const child of this.set.stage.children) child.visible = false;
  }

  /** Seekable across dropped frames, including a portrait-to-landscape turn during the punchline. */
  draw(ageSeconds: number, width: number, height: number, grid?: ContactGrid) {
    // The epsilon keeps an exact tick sampled in seconds on its own side of a contact.
    const tick = ageSeconds / STEP + 1e-7;
    const tail = tick - this.last;
    if (!this.code || tail >= 104) {
      if (this.code) this.stop();
      return false;
    }
    if (width <= 0 || height <= 0) return true;
    this.view.visible = true;
    const unit = Math.min(width / 600, height / 475);
    const { stage, cast } = this.set;
    this.set.drop = Math.max(0, (height * 0.41) / unit - 191);
    this.set.edge = width / (2 * unit) + 205;
    stage.position.set(width / 2, height * 0.42);
    stage.scale.set(this.mirror * unit, unit);
    stage.alpha = 1 - ease.inQuad((tail - 78) / 26);
    for (const who of cast)
      who.mark(tick, width, height, unit, this.mirror, grid);
    this.pose(this.code, tick);
    return true;
  }
}
