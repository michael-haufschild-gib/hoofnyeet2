import { Text } from 'pixi.js';
import type { VisionId } from '../../sim/gear/visions';
import type { Layout } from '../stage';

/** What each vision mutters in the corner of the screen while it is on. */
const LINES: Record<VisionId, readonly string[]> = {
  noir: [
    'IT WAS RAINING ORGANS.',
    'IT ALWAYS RAINS ORGANS.',
    'THE GOOSE KNEW TOO MUCH.',
    'SHE HAD LEGS. FOUR.',
    'I NEEDED A VET. NEAT.',
  ],
  acid: [
    'THE COLOURS ARE FINE.',
    'YOU ARE FINE.',
    'IS THE SUN STARING?',
    'DO NOT LICK THE SCREEN.',
  ],
  drunk: [
    'HIC.',
    'I AM FINE TO KICK.',
    'WHO MOVED THE FLOOR?',
    'ONE MORE FOR THE ROAD.',
  ],
  vhs: [
    'PLAY >',
    'TRACKING...',
    'PROPERTY OF VIDEO HUT',
    'DO NOT REWIND THE HORSE',
  ],
  budget: [
    'PLACEHOLDER ART',
    'TODO: GRAPHICS',
    'FPS: YES',
    'MISSING: dignity.png',
  ],
  thermal: [
    'TARGETS: ALL OF THEM',
    'THREAT: ADORABLE',
    'BODY TEMP: DROPPING',
    'SCANNING FOR SNACKS',
  ],
  rain: [
    'WAKE UP, PONY...',
    'THE GIBLETRIX HAS YOU.',
    'FOLLOW THE WHITE GOOSE.',
    'KNOCK, KNOCK.',
    'THERE IS NO SPLEEN.',
  ],
};

const INK: Record<VisionId, number> = {
  noir: 0xf0f0f0,
  acid: 0xff9be8,
  drunk: 0xffd0a0,
  vhs: 0xffffff,
  budget: 0xb8e986,
  thermal: 0xffd75a,
  rain: 0x6dff8c,
};

/** Letters typed a second. */
const SPEED = 22;
/** Seconds a finished line stays up, and the wait before the next one. */
const HOLD = 3.2;
const GAP = 2.2;
/** Seconds a level gets to announce itself before the muttering starts. */
const LEAD = 4;

/**
 * A line of terminal text in the corner, typed out a letter at a time: the
 * running commentary of whichever vision the level is being seen through.
 */
export class Captions {
  readonly view = new Text({
    text: '',
    style: {
      fontFamily: 'Courier New, Courier, monospace',
      fontWeight: 'bold',
      fontSize: 17,
      fill: 0xffffff,
      stroke: { color: 0x10060c, width: 4, join: 'round' },
    },
  });
  private vision: VisionId | null = null;
  private line = 0;
  private age = -LEAD;
  private typed = -1;

  constructor() {
    this.view.anchor.set(1, 0);
  }

  private type(text: string) {
    const span = text.length / SPEED + HOLD;
    const up = this.age >= 0 && this.age <= span;
    const count = up ? Math.min(text.length, Math.floor(this.age * SPEED)) : 0;
    if (count === this.typed) return;
    this.typed = count;
    const cursor = count > 0 && count < text.length ? '_' : '';
    this.view.text = text.slice(0, count) + cursor;
  }

  /** The right end of the status line doubles as the vision's typewriter. */
  update(vision: VisionId | null, layout: Layout, dt: number) {
    if (vision !== this.vision) {
      this.vision = vision;
      this.line = 0;
      this.age = -LEAD;
      this.typed = -1;
      if (vision) this.view.tint = INK[vision];
    }
    this.view.visible = false;
    if (!vision) return;
    const lines = LINES[vision];
    const text = lines[this.line % lines.length] ?? '';
    this.age += dt;
    if (this.age > text.length / SPEED + HOLD + GAP) {
      this.age = 0;
      this.line += 1;
    }
    this.type(text);
    this.view.visible = this.typed > 0;
    const { ui, board } = layout;
    this.view.scale.set(
      Math.min(ui * 0.82, board.flank / (11 * text.length + 4)),
    );
    this.view.position.set(board.right, board.statusY - this.view.height / 2);
  }
}
