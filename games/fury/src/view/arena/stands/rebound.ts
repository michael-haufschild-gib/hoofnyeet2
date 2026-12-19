import { Container, Sprite, Texture } from 'pixi.js';
import type { ActorId } from '../../../sim/content/roster';
import type { FuryEvent, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { TIN_HAT } from '../../cast';
import { pictureOf } from '../../gear/acts';
import type { TicketHolder } from '../../players/fall';
import type { Player } from '../../players/player';

type Hit = Extract<FuryEvent, { type: 'hit' }>;
type Kill = Extract<FuryEvent, { type: 'kill' }>;
type Keepsake = 'coin' | 'shell' | 'rim' | 'hat' | 'tooth';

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
    case 'shell':
      return who ? art.actor(who) : art.common('sprites/eye');
    case 'tooth':
      return art.common('carnage/tooth');
  }
}

/** A spent hit can come back on the blades or through a jaw. The button owns the whole charge display. */
export class Rebound {
  readonly view = new Container({ label: 'rebound' });
  readonly release: { x: number; y: number; side: Side; at: number } = {
    x: 0,
    y: 0,
    side: 1,
    at: -1,
  };
  readonly hook = { x: 0, y: 0 };
  readonly from = { x: 0, y: 0, size: 0 };
  private readonly load = new Container();
  private readonly scrap = new Sprite();
  private readonly eye: Sprite;
  private readonly art: FuryArt;
  private corpse: TicketHolder | null = null;
  private body: Container | null = null;
  private rig: Player | undefined;
  private uid = -1;
  side: Side = 1;
  busy = false;

  constructor(art: FuryArt) {
    this.art = art;
    this.eye = pictureOf(art.common('sprites/eye'), 31);
    this.scrap.anchor.set(0.5);
    this.load.addChild(this.scrap, this.eye);
    this.view.addChild(this.load);
  }

  /** A checkpoint remembers how many teeth were earned, without borrowing the previous arena's actors. */
  bank(side: Side, hit?: Hit, dead?: Kill) {
    this.busy = true;
    this.side = side;
    const kind = hit ? prop(hit.kind, !!dead) : 'tooth';
    this.uid = kind === 'tooth' && dead ? dead.uid : -1;
    const texture = fragment(this.art, kind, dead?.actor);
    this.scrap.texture = texture;
    this.scrap.label = kind;
    this.scrap.visible = true;
    this.scrap.scale.set(100 / Math.max(1, texture.width, texture.height));
  }

  /** The impact still owns the whole flight. Reuse that actor only after it exits. */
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
    this.body = sprite;
    this.rig = body.player;
    this.load.addChildAt(sprite, 0);
    sprite.label = 'returned';
    sprite.position.set(0, 0);
    sprite.scale.set(
      ((Math.sign(sprite.scale.x) || 1) * 100) / scale,
      100 / scale,
    );
    sprite.rotation = 0;
    sprite.alpha = 1;
    sprite.renderable = true;
    this.scrap.visible = false;
  }

  private unhook() {
    if (this.corpse) delete this.corpse.catch;
    this.corpse = null;
    this.uid = -1;
  }

  /** An actor still in flight keeps going. Its tooth travels in its place. */
  launch(span: number, i: number) {
    this.unhook();
    this.release.at = -1;
    this.from.x = this.side * (span + 82);
    this.from.y = -74 - i * 17;
    this.from.size = this.body ? 59 : 43;
    this.hook.x = this.side * 132;
    this.hook.y = -114;
    this.view.position.set(this.from.x, this.from.y);
    this.view.rotation = 0;
    this.view.alpha = 1;
  }

  /** Return the costume before FuryArt can release this stop's textures. */
  clear() {
    this.unhook();
    this.view.removeFromParent();
    this.body?.destroy({ children: true });
    this.body = null;
    this.rig = undefined;
    this.scrap.texture = Texture.EMPTY;
    this.busy = false;
  }

  /** Let go from the moving blade or jaw. */
  letGo(time: number, side: Side) {
    this.release.x = this.view.x;
    this.release.y = this.view.y;
    this.release.at = time;
    this.release.side = side;
  }

  /** The eye lags a few frames behind the rest of the face. */
  fly(size: number, angle: number, time: number, side: Side, fright: number) {
    this.load.visible = size > 0;
    this.load.rotation = angle;
    this.load.scale.set(size / 100);
    this.rig?.flail(time * 1.77);
    this.eye.visible = fright > 0;
    if (!this.eye.visible) return;
    const up = (1 + (0.14 + 0.06 * Math.cos(19 * time)) * fright) * fright;
    this.eye.setSize(32 * up, 36 * up);
    this.eye.scale.x = -side * Math.abs(this.eye.scale.x);
    this.eye.position.set(-14 * side, -18 - 12 * fright);
    this.eye.rotation = 0.21 * side;
  }
}
