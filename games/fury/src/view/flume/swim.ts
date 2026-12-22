import { Container, type PointData } from 'pixi.js';
import {
  ease,
  type Signal,
  type Tier,
} from '../../../../../packages/core/src/index';
import { Atlas } from '../../../../../packages/render/src/index';
import type { FuryCues } from '../../audio/player';
import { REACH } from '../../sim/tuning';
import type { Enemy, EnemyKind, FuryEvent, Phase } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { Exit, Remains } from '../players/fall';
import type { Blows, Collision } from '../players/impact';
import type { CastMember } from '../players/member';
import { sheetPath, stageParts } from '../players/program';
import type { PonyView } from '../pony-view';
import { Breaststroke } from './float';
import { midwayPage } from '../scenery/midway/pages';
import { FlumeAir } from './air';
import { FlumeRocket } from './ascent';

const SWIMMERS: readonly EnemyKind[] = ['grunt', 'runner', 'tank', 'dodger'];
const PAGE = stageParts(18);
const FOAM = sheetPath('kit-bubbles');
type Knockout = Extract<FuryEvent, { type: 'kill' }>;

function swimming(e: Enemy) {
  if (e.riders || e.link !== undefined || !SWIMMERS.includes(e.kind))
    return false;
  return e.path.type === 'march' || e.path.type === 'dash';
}

/** A real kick launches one loose actor. Drives, returning ammunition and held pairs keep their owners. */
function loose(ev: Knockout, exit: Exit) {
  if (exit === 'drive' || exit === 'pop' || !SWIMMERS.includes(ev.kind))
    return false;
  return ev.cause === 'drive' || (ev.cause === 'kick' && ev.grade === 'good');
}

/** The cast owns both the swimming approach and the release into the column of bubbles. */
export class FlumeDive {
  private readonly layer: Container;
  private readonly view = new Container({ label: 'diving bell' });
  private readonly props: Breaststroke[] = [];
  private readonly jets: FlumeRocket[] = [];
  private readonly art: FuryArt;
  private readonly quality: Pick<Signal<Tier>, 'get'>;
  private readonly cues?: Pick<FuryCues, 'play'>;
  private readonly next = { [-1]: 0, 1: 0 };
  private air: FlumeAir | null = null;
  private nextSplash = 0;
  private taken = 0;
  private time = 0;
  private span = 0;
  private active = false;

  constructor(
    layer: Container,
    art: FuryArt,
    quality: Pick<Signal<Tier>, 'get'>,
    cues?: Pick<FuryCues, 'play'>,
  ) {
    this.art = art;
    this.quality = quality;
    this.cues = cues;
    this.layer = layer;
    this.view.zIndex = 6.1;
    layer.addChild(this.view);
    this.load();
  }

  /** On a trip the new page can finish after the level opens. Never pin an empty cell. */
  private load() {
    if (!PAGE || !this.art.ready(PAGE) || !this.art.ready(FOAM)) return;
    const sheet = new Atlas(this.art.get(PAGE), midwayPage(18).frames);
    this.view.once('destroyed', () => sheet.destroy());
    const bubble = this.art.frame(FOAM, 234, 310, 19, 19);
    this.air = new FlumeAir(this.view, bubble);
    for (let i = 0; i < 6; i++) {
      const prop = new Breaststroke(sheet);
      this.props.push(prop);
      this.layer.addChild(prop.view);
    }
    for (let i = 0; i < 3; i++) {
      const jet = new FlumeRocket(bubble, sheet);
      this.jets.push(jet);
      this.view.addChild(jet.view);
    }
  }

  begin(phase: Phase, time: number, span: number) {
    if (!this.air) this.load();
    this.time = time;
    this.span = span;
    this.active = phase === 'wave' || phase === 'boss' || phase === 'lull';
    const tier = this.quality.get();
    this.air?.frame(time, tier);
    for (const jet of this.jets) jet.frame(time, tier);
  }

  /** A held contact gets first refusal on its actual ring, even when the next fighter is already in the lane. */
  settle(blows: Blows) {
    for (const rig of this.props)
      if (rig.view.visible && !blows.held(rig.uid)) rig.view.visible = false;
    this.taken = 0;
  }

  /** Land outside maximum rampage reach. Preserve every horizontal mark, including the portrait bend. @hot */
  paddle(m: CastMember, e: Enemy, reach: number) {
    if (!swimming(e)) return;
    const wet = ease.smoothstep((e.d - REACH * reach * 1.5 - 5) / 87);
    if (!wet) return;
    const angle = this.time * (6.86 + 0.38 * (e.uid % 5)) + e.uid * 1.791;
    const stroke = Math.cos(angle - 0.57);
    m.y -= wet * (e.lift ? 0.56 : 1) * (39 + 17 * stroke);
    m.sprite.y = m.y;
    m.sprite.rotation -= e.side * wet * (0.28 + 0.145 * Math.sin(angle));
    m.shadow.alpha *= 1 - wet * 0.63;
    if (Math.abs(m.x) > this.span + 92 || e.actor === 'bellyFlop') return;
    while (this.props[this.taken]?.view.visible) this.taken++;
    if (this.quality.get() >= 2 && this.taken >= 4) return;
    this.props[this.taken++]?.stroke(m, e, angle, wet);
  }

  hit(ev: Collision, point: PointData | undefined, time: number) {
    if (!point || Math.abs(point.x) > this.span + 28) return;
    if (ev.type === 'hit' && ev.returned !== undefined) return;
    this.air?.hit(point.x, point.y, ev.side, time);
  }

  breathe(pony: PonyView) {
    if (this.active) this.air?.breathe(pony, this.time, this.quality.get());
  }

  /** Both cues use the same recording. Let the first wave play its full 1.3 seconds. */
  flood(time: number) {
    if (this.nextSplash || !this.air) return;
    this.nextSplash = time + 1.3;
    this.cues?.play('flume-dive');
  }

  private splash(ev: Knockout) {
    if (!this.active || this.time < this.nextSplash) return;
    this.nextSplash = this.time + 0.7;
    this.cues?.play('flume-breach', ev.side > 0 ? 0.89 : 0.16);
  }

  private grasp(uid: number) {
    for (const prop of this.props)
      if (prop.uid === uid && prop.floating) return prop;
    return null;
  }

  eject(ev: Knockout, remains: Remains, exit: Exit) {
    if (!loose(ev, exit) || this.next[ev.side] > this.time) return null;
    if (Math.abs(remains.x) > this.span + 16) return null;
    for (const jet of this.jets) {
      if (jet.view.visible) continue;
      this.next[ev.side] = this.time + 0.32;
      this.splash(ev);
      return jet.launch(
        remains,
        ev.side,
        this.time,
        this.span,
        this.grasp(ev.uid),
      );
    }
    return null;
  }

  dispose() {
    for (const prop of this.props) prop.view.destroy({ children: true });
    this.view.destroy({ children: true });
  }
}
