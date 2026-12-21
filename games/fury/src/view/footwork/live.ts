import { ease } from '../../../../../packages/core/src/index';
import type { FuryAudio } from '../../audio/audio';
import { startFootworkSound } from '../../audio/footwork';
import { actorDef } from '../../sim/content/roster';
import { STEP } from '../../sim/tuning';
import type { FootCode, FootMark } from '../../sim/types/footwork';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { CastView } from '../cast';
import { CONTACT_LANE } from '../pony/strike';
import type { FuryStage, Layout } from '../stage';
import { FootworkShow } from './performance';
import { StrikeTarget } from './target';

type Cast = Pick<CastView, 'where' | 'portrait' | 'blows'>;
type Hit = Extract<FuryEvent, { type: 'hit' }>;
type Death = Extract<FuryEvent, { type: 'kill' }>;

// The empty corner at the end of the gag, relative to the first hoof.
// Acts that keep both corners busy or the whole rail clear keep the wide bill.
const FREE_CORNER: Partial<Record<FootCode, 'same' | 'opposite'>> = {
  'LLRR.LLR': 'opposite', // rising tread
  'LRRL.LL': 'opposite', // sausage
  'LRRL.RR': 'same', // skillet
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

// On one tick several blows can land on the same tank. Only the blow
// immediately responsible for the kill takes its cutout off the field.
function fallen(
  events: readonly FuryEvent[],
  from: number,
  uid: number,
): Death | undefined {
  for (let i = from; i < events.length; i++) {
    const ev = events[i];
    if (ev?.type === 'hit' && ev.uid === uid) return;
    if (ev?.type === 'kill' && ev.uid === uid)
      return ev.cause === 'special' ? ev : undefined;
  }
  return undefined;
}

// The boss and bank already own their final bows.
function loan(cast: Cast, s: FuryState, victim?: Death) {
  if (!victim || victim.kind === 'boss' || victim.kind === 'pinata') return;
  const texture = cast.portrait(s, victim);
  return texture.width > 1 ? texture : undefined;
}

type Grid = Pick<Layout, 'width' | 'play' | 'zoom' | 'cx' | 'ground' | 'roof'>;
interface Take {
  readonly show: FootworkShow;
  readonly aim: StrikeTarget;
  readonly release: ReturnType<typeof startFootworkSound>;
  readonly mark: FootMark;
  readonly start: number;
  grid?: Grid;
  impact?: number;
}

// The props share the fight camera with their victims. Undo only the authored
// layout here. Pan, shake, roll, screen inversion and close-ups all stay live.
function place(take: Take, layout: Layout, ponyDepth: number, tick: number) {
  const frame = take.grid;
  const grid = frame && (layout.roof || frame.roof) ? frame : layout;
  const { view } = take.show;
  const unit = 1 / grid.zoom;
  view.scale.set(unit);
  view.position.set(-grid.cx * unit, -grid.ground * unit);
  const front = take.impact !== undefined && tick - take.impact < 14;
  view.zIndex = Math.min(ponyDepth, CONTACT_LANE) - (front ? 0.25 : 0.5);
  return grid;
}

/** One independently timed stage performance per live command, sharing the fight camera. */
export class LiveFootwork {
  private readonly stage: FuryStage;
  private readonly audio: FuryAudio;
  private readonly art: FuryArt;
  private readonly live: Take[] = [];
  private readonly spare: FootworkShow[] = [];

  constructor(stage: FuryStage, art: FuryArt, audio: FuryAudio) {
    this.stage = stage;
    this.art = art;
    this.audio = audio;
  }

  private borrow(code: FootCode) {
    const show = this.spare.at(-1)?.matches(code)
      ? this.spare.pop()
      : this.spare.shift();
    return show ?? new FootworkShow(this.art);
  }

  private open(mark: FootMark, s: FuryState, cast: Cast) {
    const current = s.meter.special;
    const move = current?.footwork?.code === mark.code ? current : undefined;
    const show = this.borrow(mark.code);
    show.start(mark.code, mark.side);
    this.stage.actors.addChild(show.view);
    this.live.push({
      show,
      mark,
      start: s.step,
      aim: new StrikeTarget(cast, move),
      release: startFootworkSound(this.audio, mark.code, mark.side, 'live'),
    });
  }

  private performer(code: FootCode) {
    for (const take of this.live) if (take.mark.code === code) return take;
    return undefined;
  }

  private strike(
    cast: Cast,
    s: FuryState,
    ev: Hit,
    events: readonly FuryEvent[],
    from: number,
  ) {
    const ticket = ev.footwork;
    if (!ticket) return;
    const take = this.performer(ticket.code);
    if (!take) return;
    const { width, play, cx, ground, zoom, roof } = this.stage.layout;
    take.grid ??= { width, play, cx, ground, zoom, roof };
    take.impact = s.step;
    const grid = roof || take.grid.roof ? take.grid : this.stage.layout;
    const member = cast.where(ev.uid);
    const victim = fallen(events, from, ev.uid);
    take.release.hit(ticket.strike, victim !== undefined);
    const height = member?.h ?? (victim ? actorDef(victim.actor).h : 72);
    const x = member?.x ?? ev.x;
    const y = member?.y ?? -ev.y - height / 2;
    const portrait = loan(cast, s, victim);
    const taken = take.show.hit(
      grid.cx + x * grid.zoom,
      grid.ground + y * grid.zoom,
      height * grid.zoom,
      portrait,
      ticket.strike,
    );
    if (taken && portrait) cast.blows.carried.add(ev.uid);
  }

  // Only advancing fights can reclaim future cues after the device wakes.
  private resume(s: FuryState) {
    if (s.phase === 'wave' || s.phase === 'lull' || s.phase === 'boss')
      for (const take of this.live)
        take.release.resume((s.step - take.start) * STEP);
  }

  /** Read contacts before normal combat removes fallen actors. */
  read(cast: Cast, s: FuryState, events: readonly FuryEvent[]) {
    if (cast.blows.carried.size) cast.blows.carried.clear();
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev?.type === 'special' && ev.stage === 'fire' && ev.footwork)
        this.open(ev.footwork, s, cast);
      if (ev?.type === 'hit' && ev.footwork)
        this.strike(cast, s, ev, events, i + 1);
    }
    this.resume(s);
  }

  /** A fresh contact passes in front of other props, always behind the working hooves. */
  pose(s: FuryState, renderTime: number, ponyDepth = CONTACT_LANE) {
    if (!this.live.length) return;
    if (s.phase === 'dead' || s.phase === 'pick' || s.phase === 'travel')
      return this.stop();
    const press = this.closeUp(s, renderTime);
    for (let i = this.live.length - 1; i >= 0; i--) {
      const take = this.live[i];
      if (!take) continue;
      const age =
        (s.step - take.start) * STEP + Math.max(0, renderTime - s.time);
      const grid = place(take, this.stage.layout, ponyDepth, s.step);
      if (
        !take.show.draw(
          age,
          grid.width,
          grid.play,
          press,
          take.aim.screen(s, grid),
        )
      )
        this.retire(i);
    }
  }

  private closeUp(s: FuryState, renderTime: number) {
    return s.phase === 'clear' && this.stage.pressCorner
      ? ease.smoothstep((renderTime - s.since) / 0.2)
      : 0;
  }

  /** The check button lands opposite the opening kick. */
  get switchWing(): Side | 0 {
    for (const take of this.live)
      if (take.mark.code === 'LLXLL.RX') return take.mark.side === -1 ? 1 : -1;
    return 0;
  }

  /** No more notices in the air during a chain. */
  get callSlot() {
    const mark = this.live[0]?.mark;
    if (!mark || this.live.length > 1) return;
    if (this.switchWing) return 'inner';
    const corner = FREE_CORNER[mark.code];
    if (!corner) return;
    const side = corner === 'same' ? mark.side : -mark.side;
    return side < 0 ? 'west' : 'east';
  }

  /** True through the last visual beat, even for releases longer than the guard. */
  get onStage() {
    return this.live.length > 0;
  }

  private retire(index: number) {
    const take = this.live[index];
    if (!take) return;
    this.live.splice(index, 1);
    take.release();
    take.show.stop();
    // Keep two warm sets for alternating families without retaining the entire book.
    if (this.spare.length === 2) this.spare.shift()?.dispose();
    this.spare.push(take.show);
  }

  /** Give all borrowed faces back before releasing the level atlas. */
  stop() {
    while (this.live.length) this.retire(this.live.length - 1);
  }

  /** The host still owns the loaded textures and audio device. */
  dispose() {
    this.stop();
    for (const show of this.spare) show.dispose();
    this.spare.length = 0;
  }
}
