import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { venueAt } from '../../sim/content/venues';
import { CIRCUIT } from '../../sim/content/worlds';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { Banner } from '../banner';
import type { CastView } from '../cast';
import { pictureOf, type Acts } from '../gear/acts';
import type { Headliner } from '../headliners/headliner';
import type { FuryStage } from '../stage';
import { CapturedCourt, writMark } from './writ';

type AppealStage = {
  stage: FuryStage;
  cast: CastView;
  banner: Banner;
  art: FuryArt;
  extras: Acts;
  stolen?: StolenBench;
};

const CUFF = new Point(87, 8);
const POST = new Point(-111, -17);

/** The second throne may appeal once, while a genuine late volley is leaving the coffin. */
export function stealBench(show: AppealStage, s: FuryState, uid: number) {
  if (s.stop !== 2 * CIRCUIT - 1 || s.phase !== 'boss' || s.duel || s.rampart)
    return;
  if (show.stolen) {
    if (show.stolen.culprit === uid) show.stolen.yank(s.time);
    return;
  }
  const e = s.enemies.find((a) => a.uid === uid);
  if (
    e?.actor !== 'blueSun' ||
    e.count <= 1 ||
    e.hp * 2 > e.maxHp ||
    venueAt(s.route, s.stop).level !== 24
  )
    return;
  const grab = show.cast.headliner(uid)?.getChildByLabel('salute', true);
  if (!grab) return;
  const court = new StolenBench(show.art, uid, grab, s.time, e.side);
  show.stolen = show.stage.actors.addChild(court);
  show.banner.show({
    title: 'OBJECTION!',
    sub: 'KEEP KICKING!',
    span: 1.2,
    move: 'warning',
  });
}

function cord() {
  const rope = new Graphics({ label: 'red tape' })
    .roundRect(0, -4.6, 100, 9.2, 2)
    .fill(0x4b1024)
    .roundRect(0, -3.3, 100, 6.6, 2)
    .fill(0xbe1b22);
  for (let i = 0; i < 30; i++) {
    const x = i * 3.3;
    rope
      .poly([x, -2.6, x + 1.1, -2.6, x + 2.6, 0.7, x + 1.8, 0.7])
      .fill(0xff9a61);
  }
  return rope;
}

// The shader sits on a moving joint. Roll the coat around that joint so
// the face meets all three wigs even after a glancing return or a resize.
function flight(actor: Headliner, time: number, side: Side) {
  const { view } = actor;
  const disc = view.getChildByLabel('solar-disc') ?? view;
  const { x, y, rotation } = view;
  const sx = view.scale.x,
    sy = view.scale.y;
  const mark = new Point();
  return (p: number, low: number) => {
    actor.finish(time + 0.33 * p);
    const drop = Math.sin(Math.PI * ease.linear(p / 0.27));
    const lift = ease.smoothstep((p - 0.08) / 0.23);
    const spin = ease.linear((p - 0.24) / 0.76);
    view.rotation = rotation + side * (0.94 * drop + spin * Math.PI * 2);
    view.scale.set(
      sx + (0.45 * Math.sign(sx) - sx) * lift,
      sy + (0.45 - sy) * lift,
    );
    writMark(p, side, low, mark);
    const dx = (disc.x - view.pivot.x) * view.scale.x;
    const dy = (disc.y - view.pivot.y) * view.scale.y;
    const c = Math.cos(view.rotation),
      r = Math.sin(view.rotation);
    view.x = x + (mark.x - dx * c + dy * r - x) * lift;
    view.y = y + drop * 53 + (mark.y - dx * r - dy * c - y) * lift;
  };
}

/** A scoreless bench rides behind live threats and moves forward only after the lethal hit. */
export class StolenBench extends Container {
  readonly culprit;
  private readonly started;
  private readonly side;
  private readonly hand;
  private readonly court;
  private readonly knot;
  private readonly rope = cord();
  private readonly end = new Point();
  private readonly grip = new Point();

  constructor(
    art: FuryArt,
    uid: number,
    hand: Container,
    time: number,
    side: Side,
  ) {
    super({ label: 'stolen bench', zIndex: -10 });
    this.culprit = uid;
    this.started = time;
    this.side = side;
    this.hand = hand;
    this.court = new CapturedCourt(art);
    this.knot = pictureOf(art.stuntProp('LLRR', 9), 39);
    this.knot.label = 'hijack knot';
    this.addChild(this.rope, this.court.platform, this.knot, this.court.hair);
  }

  override destroy() {
    if (this.destroyed) return;
    this.court.platform.destroy({ children: true });
    super.destroy({ children: true, context: true });
  }

  private tether(p: number) {
    const { end, grip, knot, rope } = this;
    knot.visible = rope.visible = p < 0.31;
    if (!rope.visible) return;
    this.toLocal(CUFF, this.hand, grip);
    this.toLocal(POST, this.court.platform, end);
    const dx = end.x - grip.x,
      dy = end.y - grip.y;
    rope.position.copyFrom(grip);
    rope.rotation = Math.atan2(dy, dx);
    rope.scale.x =
      Math.hypot(dx, dy) * 0.01 * (1 - ease.outQuad((p - 0.13) / 0.18));
    knot.position.copyFrom(grip);
    knot.rotation = rope.rotation - 0.56;
  }

  /** The second shot yanks the bench by its corner, once per actual discharge. */
  yank(time: number) {
    this.court.fired = time - this.started;
  }

  /** Keep the rope on the live wrist through hit-stop. */
  update(show: AppealStage, s: FuryState, time: number) {
    if (s.phase === 'dead' || this.destroyed) {
      delete show.stolen;
      this.destroy();
      return;
    }
    if (!show.cast.headliner(this.culprit)) return;
    const age = time - this.started;
    this.court.stage(show.stage.layout, age, this.side, 0, 0);
    this.tether(0);
    this.court.fire(age, 0, 0, this.side);
  }

  /** A single handoff from contact. Break up on the original beat, then give the wigs a landing. */
  launch(
    show: AppealStage,
    actor: Headliner,
    time: number,
    span: number,
    side: Side,
    burst: () => void,
  ) {
    const duration = span + 0.62;
    const pose = flight(actor, time, side);
    this.zIndex = 1;
    this.court.platform.zIndex = -10;
    show.stage.actors.addChild(this.court.platform);
    this.addChildAt(actor.view, this.getChildIndex(this.court.hair));
    show.extras.play(
      duration,
      this,
      (k) => {
        const sec = k * duration;
        const p = ease.linear(sec / span);
        const tail = Math.max(0, sec - span);
        const age = time - this.started + sec;
        this.court.stage(show.stage.layout, age, this.side, p, tail);
        if (!actor.view.destroyed) {
          pose(p, this.court.low);
          this.tether(p);
        }
        this.court.fire(age, p, tail, side);
      },
      () => {
        delete show.stolen;
      },
    );
    show.extras.after(span, () => {
      burst();
      actor.dispose();
    });
  }
}
