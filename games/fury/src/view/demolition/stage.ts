import { Container } from 'pixi.js';
import { soundDemolition } from '../../audio/demolition';
import type { FuryCue } from '../../audio/cues';
import type { FuryCues } from '../../audio/player';
import { venueAt } from '../../sim/content/venues';
import {
  demolitionDamage,
  demolitionResult,
  workshopTick,
} from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { DemolitionTarget } from '../../sim/types/demolition';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { CapsPort } from '../../../../../packages/core/src/index';
import type { Rig } from '../../../../../packages/rig/src/index';
import type { FuryArt } from '../art';
import { venuePainting } from '../players/program';
import type { FuryStage, Layout } from '../stage';
import { ScrapBoard, type ScrapRecord } from './board';
import { ScrapBuck } from './buck';
import { ScrapFloor } from './floor';
import { ScrapFireworks } from './fireworks';
import { ScrapMarquee } from './marquee';
import { ScrapSalute } from './salute';
import { ScrapTarget } from './target';
import { SCRAP_CATCH_TICK } from './watch';

const BREAK: Record<DemolitionTarget, FuryCue> = {
  trabant: 'kill-tank',
  challenger: 'fridge-land',
  orphanage: 'glove-boing',
  box: 'scissor-rip',
  binder: 'proc-carbon',
  moon: 'nova-glass',
  planet: 'clang',
  cabinet: 'coins-few',
};

/** A brief playfield between two venues. Its children share the trip's art and the hero's rig. */
export class ScrapStage {
  readonly view = new Container({ label: 'demolition' });
  private readonly room = new Container({ label: 'workshop' });
  private readonly fireworks = new ScrapFireworks();
  private readonly marquee = new ScrapMarquee();
  private readonly floor;
  private readonly salute;
  private readonly target;
  private readonly buck;
  private readonly board;
  private readonly cues;
  private readonly round;
  private readonly layers;
  private readonly motion;
  private last?: Layout;

  constructor(
    stage: Pick<FuryStage, 'scene' | 'fight' | 'screen'>,
    art: FuryArt,
    pony: { readonly rig: Rig; readonly motion: CapsPort['motion'] },
    cues: Pick<FuryCues, 'play'>,
    s: FuryState,
    previous: ScrapRecord,
  ) {
    const round = s.demolition;
    const parent = stage.screen.parent;
    if (!round || !parent)
      throw new Error('Demolition requires a live stage and a target');
    this.round = round;
    this.motion = pony.motion;
    this.cues = cues;
    const backdrop = venuePainting(venueAt(s.route, s.stop - 1));
    this.floor = new ScrapFloor(art.get(backdrop));
    this.target = new ScrapTarget(art, round, this.motion === 'reduced');
    this.board = new ScrapBoard(round, previous, art);
    this.salute = new ScrapSalute(art, round.target);
    this.buck = new ScrapBuck(art, pony.rig);
    this.room.addChild(this.buck.shadow, this.target.view, this.buck.view);
    this.view.addChild(
      this.floor.view,
      this.salute.view,
      this.room,
      this.fireworks.view,
      this.board.view,
      this.marquee.view,
    );
    this.layers = [stage.scene, stage.fight, stage.screen].map((layer) => ({
      layer,
      visible: layer.visible,
    }));
    for (const item of this.layers) item.layer.visible = false;
    parent.addChild(this.view);
  }

  /** Each hit sounds on its simulation tick, even when two feet land before one frame. */
  read(s: FuryState, events: readonly FuryEvent[]) {
    const elapsed = s.step - s.levelStep;
    const workshop = workshopTick(elapsed);
    for (const ev of events) {
      if (ev.type !== 'kick' || !ev.demolition) continue;
      this.target.hit(workshop, ev);
      this.buck.kick(s, ev);
      this.board.press(ev.side);
      this.cues.play(
        ev.grade === 'perfect' ? 'kick-perfect' : 'kick-good',
        ev.demolition.damage / (demolitionDamage(this.round) + 1),
      );
      if (ev.demolition.reaction === 'break')
        this.cues.play(BREAK[this.round.target]);
    }
    soundDemolition(
      this.cues,
      elapsed,
      workshop - this.round.ticks,
      demolitionResult(this.round),
    );
  }

  /** Advance the acting through the result hold after the recorded clock has stopped. */
  draw(s: FuryState, layout: Layout, dt: number, taps: readonly unknown[]) {
    if (this.last !== layout) {
      this.last = layout;
      const roof = this.board.fit(layout);
      this.floor.fit(layout, roof, this.room, this.target.vault.lift);
      this.salute.fit(layout, roof, this.room);
      this.marquee.fit(layout, this.room, roof, this.target.vault.lift);
    }
    const elapsed = s.step - s.levelStep;
    const workshop = workshopTick(elapsed);
    const age = workshop - this.round.ticks;
    const reduced = this.motion === 'reduced';
    const pose = reduced ? SCRAP_CATCH_TICK + 42 : age;
    const result = demolitionResult(this.round);
    this.floor.draw(elapsed * STEP, layout, this.round);
    const span = layout.width - layout.safe.left - layout.safe.right;
    this.target.pose(workshop, span / (2 * this.room.scale.x));
    this.buck.draw(s, this.target.vault);
    this.board.draw(layout, dt, taps, this.floor.watchTop, pose);
    if (result === 'wrecked') {
      this.salute.draw(pose, this.board.prize);
      this.fireworks.draw(
        layout,
        this.room,
        age,
        reduced,
        this.marquee.ribbonBottom,
      );
    }
    this.marquee.draw(
      elapsed,
      reduced,
      result,
      age,
      this.board.stamp,
      this.floor.displacedCaption ?? this.board.name,
    );
  }

  /** Restore the ordinary controls before the arriving arena can free the outgoing atlas. */
  dispose() {
    if (this.view.destroyed) return;
    for (const item of this.layers) item.layer.visible = item.visible;
    this.buck.dispose();
    this.target.dispose();
    this.view.destroy({ children: true, context: true });
  }
}
