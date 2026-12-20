import type { FuryAudio } from '../../audio/audio';
import { startFootworkSound } from '../../audio/footwork';
import { actorDef } from '../../sim/content/roster';
import { STEP } from '../../sim/tuning';
import type { FootMark } from '../../sim/types/footwork';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { CastView } from '../cast';
import type { FuryStage } from '../stage';
import { FootworkShow } from './performance';

type Cast = Pick<CastView, 'where'>;
type Hit = Extract<FuryEvent, { type: 'hit' }>;
type Death = Extract<FuryEvent, { type: 'kill' }>;

function fallen(events: readonly FuryEvent[], uid: number): Death | undefined {
  for (const ev of events)
    if (ev.type === 'kill' && ev.uid === uid && ev.cause === 'special')
      return ev;
  return undefined;
}

/** The live cast supplies real victims before combat detaches them. The camera moves behind the act. */
export class LiveFootwork {
  private readonly stage: FuryStage;
  private readonly art: FuryArt;
  private readonly audio: FuryAudio;
  private readonly show: FootworkShow;
  private release?: () => void;
  private start = 0;
  private move?: FootMark;

  constructor(stage: FuryStage, art: FuryArt, audio: FuryAudio) {
    this.stage = stage;
    this.art = art;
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
    this.show.start(mark.code, mark.side);
    this.release = startFootworkSound(this.audio, mark.code, mark.side);
  }

  private strike(cast: Cast, ev: Hit, events: readonly FuryEvent[]) {
    const ticket = ev.footwork;
    if (!ticket || this.move?.code !== ticket.code) return;
    const { world, screen } = this.stage;
    const member = cast.where(ev.uid);
    const victim = fallen(events, ev.uid);
    const height = member?.h ?? (victim ? actorDef(victim.actor).h : 72);
    const root = member ?? { x: ev.x, y: -ev.y - height / 2 };
    const at = screen.toLocal(root, world);
    const face = victim ? this.art.actor(victim.actor) : undefined;
    this.show.hit(at.x, at.y, height * world.scale.y, face, ticket.strike);
  }

  /** Resolve a scored attack against the actors on this tick, including a whole field at once. */
  read(cast: Cast, s: FuryState, events: readonly FuryEvent[]) {
    for (const ev of events) {
      if (ev.type === 'special' && ev.stage === 'fire')
        this.open(ev.footwork, s.step);
      if (ev.type === 'hit' && ev.footwork) this.strike(cast, ev, events);
    }
  }

  /** The comic release outlasts the final hit. The animation uses the same ticks as damage. */
  pose(s: FuryState, renderTime: number) {
    if (!this.move) return;
    if (s.phase === 'dead' || s.phase === 'pick' || s.phase === 'travel')
      return this.stop();
    const { width, play } = this.stage.layout;
    const age = (s.step - this.start) * STEP + Math.max(0, renderTime - s.time);
    if (!this.show.draw(age, width, play)) this.stop();
  }

  /** Give borrowed faces back before the next set releases them. */
  stop() {
    if (!this.move) return;
    this.release?.();
    this.release = undefined;
    this.move = undefined;
    this.show.stop();
  }

  /** The host still owns the loaded textures and the audio device. */
  dispose() {
    this.stop();
    this.show.dispose();
  }
}
