import { ease } from '../../../../../packages/core/src/index';
import type { FuryAudio } from '../../audio/audio';
import { startFootworkSound } from '../../audio/footwork';
import { actorDef } from '../../sim/content/roster';
import { STEP } from '../../sim/tuning';
import type { FootCode, FootMark } from '../../sim/types/footwork';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { CastView } from '../cast';
import { hangBackdrop } from '../controls/gravity';
import type { FuryStage, Layout } from '../stage';
import { FootworkShow } from './performance';

type Cast = Pick<CastView, 'where' | 'portrait'>;
type Hit = Extract<FuryEvent, { type: 'hit' }>;
type Death = Extract<FuryEvent, { type: 'kill' }>;

// The empty corner at the end of the gag, relative to the first hoof.
// Acts that keep both corners busy or the whole rail clear keep the wide bill.
const FREE_CORNER: Partial<Record<FootCode, 'same' | 'opposite'>> = {
  'LLRR.LLR': 'opposite', // rising tread
  'LRRL.LL': 'same', // sausage
  'LRRL.RR': 'opposite', // skillet
  'LRRL.RX': 'same', // pressed duck
  'LLRLR.LL': 'same', // pliers
  'LLRLR.LLR': 'same', // escaping cow
  'LLRLR.LRL': 'opposite', // bowling pins
  'LLRLR.RX': 'same', // surgeon
  'LRLRL.LL': 'same', // pipe organ
  'LRLRL.RR': 'opposite', // soloist
  'LLRRX.RR': 'opposite', // balloon
  'LRLLX.LL': 'opposite', // inverted sheep
  'LLXLL.RR': 'same', // contract
  'LLXLL.LRL': 'same', // mum
  'LLXRR.RX': 'opposite', // swinging gunner
  'LRXLL.LLR': 'same', // turning chef
  'LRXLL.LRL': 'opposite', // buffet lid
  'LRXLL.RX': 'same', // flying rib
  'LRXRR.LLR': 'opposite', // dinosaur
  'LRXRR.LRL': 'same', // beak
  'LRXRR.RX': 'same', // eye in the zipper
};

function fallen(events: readonly FuryEvent[], uid: number): Death | undefined {
  for (const ev of events)
    if (ev.type === 'kill' && ev.uid === uid && ev.cause === 'special')
      return ev;
  return undefined;
}

/** The live cast supplies real victims before combat detaches them. The camera moves behind the act. */
export class LiveFootwork {
  private readonly stage: FuryStage;
  private readonly audio: FuryAudio;
  private readonly show: FootworkShow;
  private release?: ReturnType<typeof startFootworkSound>;
  private start = 0;
  private move?: FootMark;
  private painted: Layout;
  private grid?: Pick<
    Layout,
    'width' | 'play' | 'cx' | 'ground' | 'zoom' | 'roof'
  >;

  constructor(stage: FuryStage, art: FuryArt, audio: FuryAudio) {
    this.stage = stage;
    this.painted = stage.layout;
    this.audio = audio;
    this.show = new FootworkShow(art);
    stage.screen.addChildAt(
      this.show.view,
      stage.screen.getChildIndex(stage.overhead) + 1,
    );
  }

  private open(mark: FootMark | undefined, tick: number) {
    this.stop();
    if (!mark) return;
    this.move = mark;
    this.start = tick;
    this.camera();
    this.show.start(mark.code, mark.side);
    this.release = startFootworkSound(this.audio, mark.code, mark.side);
  }

  private strike(
    cast: Cast,
    s: FuryState,
    ev: Hit,
    events: readonly FuryEvent[],
  ) {
    const ticket = ev.footwork;
    if (!ticket || this.move?.code !== ticket.code) return;
    const { world, layout } = this.stage;
    const { width, play, cx, ground, zoom, roof } = layout;
    this.grid ??= { width, play, cx, ground, zoom, roof };
    const member = cast.where(ev.uid);
    const victim = fallen(events, ev.uid);
    const height = member?.h ?? (victim ? actorDef(victim.actor).h : 72);
    const root = member ?? { x: ev.x, y: -ev.y - height / 2 };
    const face = victim ? cast.portrait(s, victim) : undefined;
    // A resize replaces the layout before the next stage.frame moves the
    // world. Its old transform would register a new strike on the old floor.
    if (this.painted !== layout) {
      const frame = this.camera();
      return this.show.hit(
        frame.cx + root.x * frame.zoom,
        frame.ground + root.y * frame.zoom,
        height * frame.zoom,
        face,
        ticket.strike,
      );
    }
    const at = this.show.view.toLocal(root, world);
    this.show.hit(
      at.x,
      at.y,
      height * Math.abs(world.scale.y / this.show.view.scale.y),
      face,
      ticket.strike,
    );
  }

  /** Resolve a scored attack against the actors on this tick, including a whole field at once. */
  read(cast: Cast, s: FuryState, events: readonly FuryEvent[]) {
    for (const ev of events) {
      if (ev.type === 'special' && ev.stage === 'fire')
        this.open(ev.footwork, s.step);
      if (ev.type === 'hit' && ev.footwork) this.strike(cast, s, ev, events);
    }
    // A paused menu can wake the device. Only an advancing fight can reclaim its strikes.
    if (s.phase === 'wave' || s.phase === 'lull' || s.phase === 'boss')
      this.release?.resume((s.step - this.start) * STEP);
  }

  // A ceiling flip moves the whole set. On the floor the set fills the
  // resized screen and individual impacts follow the fighting grid.
  private camera() {
    const { layout } = this.stage;
    const { view } = this.show;
    const grid = this.grid;
    if (!grid || (!layout.roof && !grid.roof)) {
      view.scale.x = 1;
      view.x = 0;
      hangBackdrop(view, layout);
      return layout;
    }
    const scale = layout.zoom / grid.zoom;
    const down = layout.roof ? -scale : scale;
    view.scale.set(scale, down);
    view.position.set(
      layout.cx - grid.cx * scale,
      (layout.roof || layout.ground) - grid.ground * down,
    );
    return grid;
  }

  /** The comic release outlasts the final hit. The animation uses the same ticks as damage. */
  pose(s: FuryState, renderTime: number) {
    this.painted = this.stage.layout;
    if (!this.move) return;
    if (s.phase === 'dead' || s.phase === 'pick' || s.phase === 'travel')
      return this.stop();
    const grid = this.camera();
    const age = (s.step - this.start) * STEP + Math.max(0, renderTime - s.time);
    const press =
      s.phase === 'clear' && this.stage.pressCorner
        ? ease.smoothstep((renderTime - s.since) / 0.2)
        : 0;
    if (!this.show.draw(age, grid.width, grid.play, press, grid)) this.stop();
  }

  /** The check button lands opposite the opening kick. */
  get switchWing(): Side | 0 {
    if (this.move?.code !== 'LLXLL.RX') return 0;
    return this.move.side === -1 ? 1 : -1;
  }

  /** Room for a second announcement. The switch leaves the middle free. */
  get callSlot() {
    if (!this.move) return;
    if (this.switchWing) return 'inner';
    const corner = FREE_CORNER[this.move.code];
    if (!corner) return;
    const side = corner === 'same' ? this.move.side : -this.move.side;
    return side < 0 ? 'west' : 'east';
  }

  /** True through the last visual beat, even for releases longer than the guard. */
  get onStage() {
    return !!this.move;
  }

  /** Give borrowed faces back before the next set releases them. */
  stop() {
    if (!this.move) return;
    this.release?.();
    this.release = undefined;
    this.move = undefined;
    this.grid = undefined;
    this.show.stop();
  }

  /** The host still owns the loaded textures and the audio device. */
  dispose() {
    this.stop();
    this.show.dispose();
  }
}
