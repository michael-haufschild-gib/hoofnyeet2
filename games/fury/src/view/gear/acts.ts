import { Sprite, type Container, type Texture } from 'pixi.js';
import type { FuryArt } from '../art';
import type { PartSheet } from '../players/program';

interface Act {
  age: number;
  span: number;
  view: Container;
  pose: (k: number) => void;
  done: () => void;
}

const nothing = () => {};

/** A centred sprite of a picture, scaled to stand `height` world units tall. */
export function pictureOf(texture: Texture, height: number) {
  const sprite = new Sprite(texture);
  sprite.anchor.set(0.5);
  sprite.scale.set(height / Math.max(1, texture.height));
  return sprite;
}

/** A joint cut from a costume page, centred until the act sets its pivot. */
export function stuntProp(
  art: FuryArt,
  page: PartSheet,
  layer: Container,
  i: number,
  height: number,
  label: string,
) {
  const part = pictureOf(art.cutout(page, i), height);
  part.label = label;
  layer.addChild(part);
  return part;
}

/** Short-lived pictures, each posed by how far through its life it is. */
export class Acts {
  private readonly acts: Act[] = [];
  private readonly cues: { at: number; play: () => void }[] = [];
  private clock = 0;
  private readonly layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
  }

  /**
   * Shows `view` for `span` seconds. `pose` is called with 0..1 every
   * frame and `done` once, just before the picture is destroyed.
   */
  play(
    span: number,
    view: Container,
    pose: (k: number) => void,
    done: () => void = nothing,
  ) {
    this.layer.addChild(view);
    pose(0);
    this.acts.push({ age: 0, span, view, pose, done });
  }

  /** A stage cue shares the cast's clock. A pause freezes it and a reset cancels it. */
  after(span: number, done: () => void) {
    const at = this.clock + span;
    const next = this.cues.findIndex((cue) => cue.at > at);
    this.cues.splice(next < 0 ? this.cues.length : next, 0, { at, play: done });
  }

  /** No remaining cast or delayed sound to advance behind a report. */
  get idle() {
    return this.acts.length === 0 && this.cues.length === 0;
  }

  /** Advances every act and removes the finished ones. */
  update(dt: number) {
    const end = this.clock + dt;
    while (this.cues[0] && this.cues[0].at <= end) {
      const cue = this.cues.shift();
      if (!cue) break;
      this.advance(cue.at);
      cue.play();
    }
    this.advance(end);
  }

  private advance(time: number) {
    const dt = time - this.clock;
    this.clock = time;
    for (let index = this.acts.length - 1; index >= 0; index -= 1) {
      const act = this.acts[index];
      if (!act) continue;
      act.age += dt;
      if (act.age < act.span) {
        act.pose(act.age / act.span);
        continue;
      }
      this.acts.splice(index, 1);
      act.done();
      act.view.destroy();
    }
  }

  /** Removes everything without finishing it. */
  clear() {
    this.cues.length = 0;
    for (const act of this.acts) act.view.destroy();
    this.acts.length = 0;
  }
}
