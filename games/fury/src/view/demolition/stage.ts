import { Container, Graphics } from 'pixi.js';
import type { FuryCue } from '../../audio/cues';
import type { FuryCues } from '../../audio/player';
import { venueAt } from '../../sim/content/venues';
import {
  demolitionDamage,
  demolitionResult,
  exposedSide,
} from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { DemolitionTarget } from '../../sim/types/demolition';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { Rig } from '../../../../../packages/rig/src/index';
import type { FuryArt } from '../art';
import { venuePainting } from '../players/program';
import type { FuryStage, Layout } from '../stage';
import { ScrapBoard } from './board';
import { ScrapBuck } from './buck';
import { ScrapFloor } from './floor';
import { ScrapTarget } from './target';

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

function arrow() {
  return new Graphics({ label: 'weak side' })
    .poly([0, 0, 24, -22, 24, -10, 37, -10, 37, 10, 24, 10, 24, 22])
    .fill(0xffda28)
    .stroke({ color: 0x2a1635, width: 5, join: 'round' });
}

/** A brief playfield between two venues. Its children share the trip's art and the hero's rig. */
export class ScrapStage {
  readonly view = new Container({ label: 'demolition' });
  private readonly room = new Container({ label: 'workshop' });
  private readonly mark = arrow();
  private readonly floor;
  private readonly target;
  private readonly bucks;
  private readonly board;
  private readonly cues;
  private readonly round;
  private readonly layers;
  private last?: Layout;

  constructor(
    stage: Pick<FuryStage, 'scene' | 'fight' | 'screen'>,
    art: FuryArt,
    rig: Rig,
    cues: Pick<FuryCues, 'play'>,
    s: FuryState,
    previous: number | null,
  ) {
    const round = s.demolition;
    const parent = stage.screen.parent;
    if (!round || !parent)
      throw new Error('Demolition requires a live stage and a target');
    this.round = round;
    this.cues = cues;
    const backdrop = venuePainting(venueAt(s.route, s.stop - 1));
    this.floor = new ScrapFloor(art.get(backdrop));
    this.target = new ScrapTarget(art, round);
    this.board = new ScrapBoard(round, previous);
    const left = new ScrapBuck(art, rig, -1, this.target.edge);
    const right = new ScrapBuck(art, rig, 1, this.target.edge);
    this.bucks = { [-1]: left, 1: right };
    this.room.addChild(
      left.shadow,
      right.shadow,
      this.target.view,
      left.view,
      right.view,
      this.mark,
    );
    this.view.addChild(this.floor.view, this.room, this.board.view);
    this.layers = [stage.scene, stage.fight, stage.screen].map((layer) => ({
      layer,
      visible: layer.visible,
    }));
    for (const item of this.layers) item.layer.visible = false;
    parent.addChild(this.view);
    this.cues.play('boss-roll');
  }

  /** Each hit sounds on its simulation tick, even when two feet land before one frame. */
  read(s: FuryState, events: readonly FuryEvent[]) {
    const elapsed = s.step - s.levelStep;
    for (const ev of events) {
      if (ev.type !== 'kick' || !ev.demolition) continue;
      this.target.hit(elapsed, ev);
      this.bucks[ev.side].kick(s, ev);
      this.board.press(ev.side);
      this.cues.play(
        ev.grade === 'perfect' ? 'kick-perfect' : 'kick-good',
        ev.demolition.damage / (demolitionDamage(this.round) + 1),
      );
      if (ev.demolition.reaction === 'break')
        this.cues.play(BREAK[this.round.target]);
      if (ev.demolition.reaction === 'finish') this.cues.play('boss-crack');
    }
    this.result(elapsed - this.round.ticks);
  }

  private result(age: number) {
    const result = demolitionResult(this.round);
    if (result === 'wrecked' && age === 24)
      this.cues.play('riverdance-applause');
    if (result === 'timeout' && age === 0) this.cues.play('last-bell');
  }

  /** Advance the acting through the result hold after the recorded clock has stopped. */
  draw(s: FuryState, layout: Layout, dt: number, taps: readonly unknown[]) {
    if (this.last !== layout) {
      this.last = layout;
      this.floor.fit(layout, this.board.fit(layout), this.room);
    }
    const elapsed = s.step - s.levelStep;
    this.floor.draw(elapsed * STEP, layout, this.round);
    this.target.pose(elapsed);
    const edge = this.target.edge;
    const { contact, height } = this.target;
    this.bucks[-1].draw(s, contact, height);
    this.bucks[1].draw(s, contact, height);
    this.mark.visible = demolitionResult(this.round) === 'playing';
    const side = exposedSide(this.round);
    this.mark.scale.x = side;
    this.mark.position.set(side * (edge + 8), -132);
    this.board.draw(layout, dt, taps);
  }

  /** Restore the ordinary controls before the arriving arena can free the outgoing atlas. */
  dispose() {
    if (this.view.destroyed) return;
    for (const item of this.layers) item.layer.visible = item.visible;
    this.bucks[-1].dispose();
    this.bucks[1].dispose();
    this.target.dispose();
    this.view.destroy({ children: true, context: true });
  }
}
