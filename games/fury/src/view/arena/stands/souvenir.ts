import { Container, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { ActorId } from '../../../sim/content/roster';
import type { FuryEvent, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { TIN_HAT } from '../../cast';
import { pictureOf } from '../../gear/acts';
import type { TicketHolder } from '../../players/fall';
import type { Player } from '../../players/player';
import { CONTACT_TIME } from '../../pony/strike';
import type { RailJoint } from './seating';

type Hit = Extract<FuryEvent, { type: 'hit' }>;
type Kill = Extract<FuryEvent, { type: 'kill' }>;
type Keepsake = 'coin' | 'shell' | 'rim' | 'hat' | 'tooth' | 'parcel';

const TURN = 2 * Math.PI;
const INBOUND = 0.275;

function prop(kind: Hit['kind'], killed: boolean): Keepsake {
  if (kind === 'pinata' || kind === 'spring') return 'coin';
  if (kind === 'shot') return 'shell';
  if (kind === 'boss' || (kind === 'tank' && !killed)) return 'rim';
  return killed ? 'tooth' : 'hat';
}

function fragment(art: FuryArt, kind: Keepsake, who: ActorId | undefined) {
  switch (kind) {
    case 'rim':
      return art.frame('/arcade/bandwagon.webp', 376, 0, 136, 136);
    case 'hat':
      return art.get(TIN_HAT);
    case 'coin':
      return art.actor('piggy', 3);
    case 'parcel':
      return art.get('/art/sprites/bonepile.webp');
    case 'shell':
      return who ? art.actor(who) : art.common('sprites/eye');
    case 'tooth':
      return art.common('carnage/tooth');
  }
}

/** The piece torn off at contact. A flung victim follows its own tooth once its ordinary flight ends. */
export class RailCatch {
  readonly view = new Container({ label: 'caught on the rail' });
  private readonly scrap = new Sprite();
  private readonly eye: Sprite;
  private readonly bandage: Sprite;
  private readonly art: FuryArt;
  private corpse: TicketHolder | null = null;
  private body: Container | null = null;
  private rig: Player | undefined;
  private uid = -1;
  private now = 0;
  private kind: Keepsake = 'tooth';
  private readonly start = { x: 0, y: 0, angle: 0, size: 0, lift: 77 };
  private departed = 0;
  private last = 0;
  private notice = false;

  constructor(art: FuryArt) {
    this.art = art;
    this.eye = pictureOf(art.common('sprites/eye'), 31);
    this.bandage = pictureOf(art.cutout('aftershock', 11), 63);
    this.scrap.anchor.set(0.5);
    this.view.addChild(this.scrap, this.bandage, this.eye);
  }

  /** One side can lose a tank hubcap, one egg shell or one coin while the owner survives. */
  ticket(hit: Hit, dead: Kill | undefined, time: number) {
    this.kind = prop(hit.kind, !!dead);
    this.uid = this.kind === 'tooth' && dead ? dead.uid : -1;
    this.setPiece(fragment(this.art, this.kind, dead?.actor));
    this.start.x = hit.x;
    this.start.y = -hit.y - 61;
    this.start.size = this.kind === 'coin' ? 24 : 36;
    this.start.angle = -hit.side * TURN;
    this.start.lift = 77;
    this.departed = time + CONTACT_TIME;
    this.notice = true;
  }

  /** A checkpoint has a count but no previous cast. Bring in bandaged bones. */
  carry() {
    this.kind = 'parcel';
    this.uid = -1;
    this.setPiece(fragment(this.art, this.kind, undefined));
    this.departed = -9;
    this.notice = false;
  }

  private setPiece(texture: Texture) {
    this.scrap.texture = texture;
    this.scrap.label = this.kind;
    this.scrap.visible = true;
    this.scrap.scale.set(100 / Math.max(1, texture.width, texture.height));
    this.bandage.visible = this.kind === 'parcel';
    this.bandage.rotation = -0.34;
    this.eye.visible = false;
  }

  /** Hand over the very same rig. No second sheep while Rapier still owns the first. */
  follow(uid: number, body: TicketHolder) {
    if (uid !== this.uid) return;
    this.corpse = body;
    body.catch = (tail) => this.accept(tail);
  }

  private accept(body: TicketHolder) {
    this.unhook();
    const sprite = body.sprite;
    const scale =
      sprite instanceof Sprite ? Math.max(1, sprite.texture.height) : 100;
    this.start.x = sprite.x;
    this.start.y = sprite.y;
    this.start.lift = body.catchArc ?? 77;
    this.start.angle = (sprite.rotation % TURN) + Math.sign(sprite.x) * TURN;
    this.start.size = Math.min(126, Math.abs(sprite.scale.y) * scale);
    this.body = sprite;
    this.rig = body.player;
    this.view.addChildAt(sprite, 0);
    sprite.label = 'wedged';
    sprite.position.set(0, 0);
    sprite.scale.set(
      ((Math.sign(sprite.scale.x) || 1) * 100) / scale,
      100 / scale,
    );
    sprite.rotation = 0;
    sprite.alpha = 1;
    sprite.renderable = true;
    this.scrap.visible = false;
    this.view.visible = false;
    this.departed = this.now;
    this.notice = true;
  }

  /** A receipt spent before a very long tumble keeps the tooth and lets the body fall normally. */
  unhook() {
    if (this.corpse) delete this.corpse.catch;
    this.corpse = null;
    this.uid = -1;
  }

  /** Return the costume before FuryArt can release this stop's textures. */
  clear() {
    this.unhook();
    this.body?.destroy();
    this.body = null;
    this.rig = undefined;
    this.scrap.texture = Texture.EMPTY;
    this.last = 0;
  }

  private look(fright: number, side: Side, time: number) {
    this.eye.visible = fright > 0;
    if (!this.eye.visible) return;
    const up = 1 + (0.14 + 0.06 * Math.cos(19 * time)) * fright;
    this.eye.setSize(32 * up * fright, 36 * up * fright);
    this.eye.scale.x = -side * Math.abs(this.eye.scale.x);
    this.eye.position.set(-14 * side, -18 - 12 * fright);
    this.eye.rotation = 0.21 * side;
  }

  /** The socket still bends on every blow but doesn't run on the spot while wedged. */
  private twitch(phase: number) {
    if (!this.rig || phase === this.last) return;
    this.last = phase;
    this.rig.flail(phase);
  }

  private struggle(time: number, side: Side) {
    if (!this.body) return 0;
    const phase = (time - this.departed + side * 0.34) % 2.67;
    if (phase < 2.29) return 0;
    return Math.sin(((phase - 2.29) * Math.PI) / 0.38);
  }

  /** Keep the returning arc inside a resized camera. The last few units are the compression of the plank. */
  lodge(
    joint: RailJoint,
    time: number,
    side: Side,
    toss: number,
    span: number,
  ) {
    this.now = time;
    const k = ease.linear((time - this.departed) / INBOUND);
    const arc = 4 * k * (1 - k);
    const squash = this.bounce(time);
    const stir = this.struggle(time, side);
    const lag = 1 - k;
    const x = Math.min(span + 36, Math.max(-span - 36, this.start.x));
    const y = Math.min(-25, Math.max(-218, this.start.y));
    const size = joint.size * (this.body || this.kind === 'parcel' ? 1 : 0.86);
    const scale = (this.start.size * lag + size * k) / 100;
    this.view.visible = time >= this.departed;
    this.view.position.set(
      (x - joint.x) * lag,
      (y - joint.y) * lag - this.start.lift * arc,
    );
    this.view.rotation =
      this.start.angle * lag +
      side * (0.37 * k + 0.9 * toss + 0.49 * squash - 0.11 * stir);
    this.view.scale.set(
      scale * (1 + 0.29 * squash),
      scale * (1 - 0.42 * squash),
    );
    this.twitch(1.3 + 0.44 * toss + arc * 0.22 + squash * 0.27 - 0.24 * stir);
    this.look(Math.max(toss, squash, 0.79 * stir), side, time);
    if (k < 1 || !this.notice) return false;
    this.notice = false;
    return true;
  }

  private bounce(time: number) {
    const elapsed = time - this.departed - INBOUND;
    if (elapsed < 0 || elapsed > 0.26) return 0;
    return Math.sin(elapsed * 37) * (1 - elapsed / 0.26);
  }

  /** Throw the same load with its eyes half a beat behind it. */
  fly(size: number, angle: number, time: number, side: Side, fright: number) {
    this.view.visible = size > 0;
    this.view.position.set(0, 0);
    this.view.rotation = angle;
    this.view.scale.set(size / 100);
    this.twitch(time * 1.77);
    this.look(fright, side, time);
  }
}
