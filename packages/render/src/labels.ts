/**
 * Labels: short words that pop out of a hit and drift up, in screen px, set
 * in a bitmap font (after Fury's quarry:lib/fury/view/popups.ts). A label
 * is keyed by the tick it went up on, so it moves with ticks alone.
 */

import type { FrameContext } from '@kiln/core';
import {
  type BitmapFont,
  BitmapFontManager,
  BitmapText,
  type Container,
} from 'pixi.js';
import { type FrameTime, secondsSince } from './acts.ts';
import { pictureGpuBytes } from './meter.ts';
import type { GpuOwner } from './scope.ts';

/** A tick and the ticks per second, as a presenter's tick sees them. */
export type TickTime = Pick<FrameContext, 'tick' | 'hz'>;

/** The bitmap font labels are set in: one catalog font face, drawn white with an outline and tinted per label. */
export interface LabelFontSpec {
  /** The bitmap font's name, unique on the page. */
  readonly name: string;
  /** The CSS family of a catalog font entry, loaded before RenderHost.font. */
  readonly family: string;
  /** px the glyphs are drawn at; a label's size scales from it. */
  readonly size: number;
  /** The outline: 0xRRGGBB and its width in px at `size`. */
  readonly stroke: { readonly color: number; readonly width: number };
  /** A compact initial character set for rapidly changing labels. Missing glyphs can still be added. */
  readonly chars?: string;
  /** Distance in px of a hard black shadow at half opacity. */
  readonly shadow?: number;
}

// Pixi 8.23 counts stroke and shadow in both the measured glyph and its
// margin. Reclaim only whole pixels of that overlap, leaving at least six
// around heavy lettering for mip sampling, with the same subpixel origin.
function gutter(spec: LabelFontSpec): number {
  if (spec.chars === undefined) return 8;
  const effects = spec.stroke.width + (spec.shadow ?? 0);
  const overlap = Math.min(spec.stroke.width, effects - 5);
  return 1 - Math.max(0, Math.floor(overlap));
}

/** An installed label font: a GpuOwner of the scope RenderHost.font was given. */
export class LabelFont implements GpuOwner {
  readonly name: string;
  /** px the glyphs are drawn at. */
  readonly size: number;
  private readonly font: BitmapFont;

  /** Installs the requested letters or printable ASCII at `resolution`. */
  constructor(spec: LabelFontSpec, resolution: number) {
    this.name = spec.name;
    this.size = spec.size;
    this.font = BitmapFontManager.install({
      name: spec.name,
      style: {
        fontFamily: spec.family,
        fontSize: spec.size,
        fill: 0xffffff,
        dropShadow: spec.shadow
          ? { color: 0x000000, alpha: 0.5, blur: 0, distance: spec.shadow }
          : false,
        stroke: {
          color: spec.stroke.color,
          width: spec.stroke.width,
          join: 'round',
        },
      },
      chars: spec.chars ?? [[' ', '~']],
      skipKerning: spec.chars !== undefined,
      resolution,
      padding: gutter(spec),
    });
    for (const page of this.font.pages)
      page.texture.source.autoGarbageCollect = false;
  }

  get label(): string {
    return `font:${this.name}`;
  }

  /** Bytes of its glyph pages on the GPU. */
  bytes(): number {
    let total = 0;
    for (const { texture } of this.font.pages)
      total += pictureGpuBytes(texture.source);
    return total;
  }

  /** Nothing to do: the pages keep their canvases, which Pixi uploads again on first use. */
  restore(): void {}

  /** Uninstalls the font; labels set in it must be gone first (a scope frees newest first). */
  dispose(): void {
    BitmapFontManager.uninstall(this.name);
  }
}

/**
 * Frames RenderHost.font waits for its face to load before it rejects
 * (5 s at 60 Hz): the face comes from a catalog font entry, loaded first.
 */
export const FONT_WAIT_FRAMES = 300;

/**
 * Resolves once a face of `spec.family` is loaded in `fonts` and
 * fonts.check passes, then one frame more (WebKit draws a new face only a
 * frame after); `nextFrame` resolves at the end of the host's next frame.
 * Rejects with an [AGENT FIX] Error after FONT_WAIT_FRAMES frames.
 */
export async function faceReady(
  fonts: FontFaceSet,
  spec: LabelFontSpec,
  nextFrame: () => Promise<void>,
): Promise<void> {
  for (let frame = 0; !faceLoaded(fonts, spec); frame += 1) {
    if (frame >= FONT_WAIT_FRAMES)
      throw new Error(
        `[AGENT FIX]: font family ${spec.family} did not load within ${FONT_WAIT_FRAMES} frames; load its catalog font entry (AssetLoader) before RenderHost.font.`,
      );
    await nextFrame();
  }
  await nextFrame();
}

/** True once a face of `spec.family` is loaded in the page and text set in it draws. */
function faceLoaded(fonts: FontFaceSet, spec: LabelFontSpec): boolean {
  let loaded = false;
  fonts.forEach((face) => {
    if (
      face.status === 'loaded' &&
      face.family.replace(/^["']|["']$/g, '') === spec.family
    )
      loaded = true;
  });
  return loaded && fonts.check(`${spec.size}px "${spec.family}"`);
}

/** How one label looks and lasts. */
export interface LabelStyle {
  /** 0xRRGGBB tint (default white). */
  readonly color?: number;
  /** Height in px (default 30). */
  readonly size?: number;
  /** Seconds on screen (default 0.75). */
  readonly span?: number;
  /** Seconds the same words stay unsaid anywhere, however far apart (default 0). */
  readonly hush?: number;
}

/** How labels move. Units: px and seconds. */
export const LABEL_FEEL = Object.freeze({
  /** Labels up at once; a new one past this retires the oldest. */
  most: 14,
  /** Rise speed, px a second (negative is up). */
  rise: -70,
  /** Same words within this many px and seconds of each other say nothing new. */
  echoPx: 90,
  echoS: 0.25,
  /** A label keeps this many px from the screen's side edges. */
  edge: 6,
  /** Where a label tries to go when its spot is taken, px from it: nudgeX[i] across, nudgeY[i] down. */
  nudgeX: Object.freeze([0, 0, 62, -62, 0, 112, -112, 0]),
  nudgeY: Object.freeze([0, -24, -8, -8, -48, -10, -10, -72]),
});

/** One label up. */
interface Shown {
  readonly text: BitmapText;
  readonly start: number;
  readonly span: number;
  readonly x: number;
  readonly y: number;
  readonly base: number;
  /** Width at its base scale, px. */
  readonly wide: number;
}

/** Floating labels in one layer, set in one LabelFont. */
export class Labels {
  private readonly layer: Container;
  private readonly font: LabelFont;
  private shown: Shown[] = [];
  private readonly spare: BitmapText[] = [];
  private screen = 0;

  /** Labels drawn into `layer` in `font`. */
  constructor(layer: Container, font: LabelFont) {
    this.layer = layer;
    this.font = font;
  }

  /** Labels up now. */
  get count(): number {
    return this.shown.length;
  }

  /** The screen is `width` px wide: no label goes past its sides. */
  fit(width: number): void {
    this.screen = width;
  }

  /**
   * Puts `words` up at screen (`x`, `y`) at tick `t`, nudged clear of the
   * labels already up, unless the same words went up within `hush`
   * seconds anywhere or a moment ago nearby.
   */
  show(
    t: TickTime,
    words: string,
    x: number,
    y: number,
    style: LabelStyle = {},
  ): void {
    const up = this.shown.filter((s) => this.age(s, t) < s.span);
    if (up.some((s) => this.echoes(s, t, words, x, y, style.hush ?? 0))) return;
    const oldest = up[0];
    let others = up.length;
    if (others >= LABEL_FEEL.most && oldest !== undefined) {
      this.retire(this.shown.indexOf(oldest));
      others -= 1;
    }
    const text = this.spare.pop() ?? this.make();
    text.text = words;
    text.tint = style.color ?? 0xffffff;
    const base = (style.size ?? 30) / this.font.size;
    text.scale.set(base);
    text.alpha = 1;
    const wide = text.width;
    const at = this.clearOf(t, x, y, wide);
    text.position.set(at.x, at.y);
    // Tilt by the labels up at tick t: `shown` keeps spent labels until the
    // next frame(), so its length depends on how often frames run.
    text.rotation = ((others % 3) - 1) * 0.06;
    this.layer.addChild(text);
    this.shown.push({
      text,
      start: t.tick,
      span: style.span ?? 0.75,
      x: at.x,
      y: at.y,
      base,
      wide,
    });
  }

  /** Floats, pops and fades every label for frame `f`, and retires those whose span ran out. */
  frame(f: FrameTime): void {
    for (let i = this.shown.length - 1; i >= 0; i -= 1) {
      const s = this.shown[i];
      if (s === undefined) continue;
      const age = Math.max(0, secondsSince(s.start, f));
      if (age >= s.span) {
        this.retire(i);
        continue;
      }
      const k = age / s.span;
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - Math.min(0.2, k);
      s.text.scale.set(s.base * pop);
      s.text.y = s.y + LABEL_FEEL.rise * age;
      s.text.alpha = Math.min(1, (s.span - age) / (s.span * 0.35));
    }
  }

  /** Takes every label down. */
  clear(): void {
    for (let i = this.shown.length - 1; i >= 0; i -= 1) this.retire(i);
  }

  /** Frees every label's text, for the scope that owns this. */
  destroy(): void {
    this.clear();
    for (const text of this.spare.splice(0)) text.destroy();
  }

  private make(): BitmapText {
    const text = new BitmapText({
      text: '',
      style: { fontFamily: this.font.name, fontSize: this.font.size },
    });
    text.anchor.set(0.5);
    return text;
  }

  private age(s: Shown, t: TickTime): number {
    return (t.tick - s.start) / t.hz;
  }

  private echoes(
    s: Shown,
    t: TickTime,
    words: string,
    x: number,
    y: number,
    hush: number,
  ): boolean {
    if (s.text.text !== words) return false;
    const age = this.age(s, t);
    if (age < hush) return true;
    const near =
      Math.abs(s.x - x) < LABEL_FEEL.echoPx &&
      Math.abs(this.yAt(s, t) - y) < LABEL_FEEL.echoPx;
    return near && age < LABEL_FEEL.echoS;
  }

  private yAt(s: Shown, t: TickTime): number {
    return s.y + LABEL_FEEL.rise * this.age(s, t);
  }

  /** How clear a spot is at tick `t`: 1 or more when no label up reaches it. */
  private roomAt(t: TickTime, x: number, y: number, wide: number): number {
    let free = 9;
    for (const s of this.shown) {
      if (this.age(s, t) >= s.span) continue;
      const room = Math.max(76, (wide + s.wide) / 2 - 10);
      const across = Math.abs(s.x - x) / room;
      const up = Math.abs(this.yAt(s, t) - y) / 22;
      free = Math.min(free, Math.max(across, up));
    }
    return free;
  }

  /** The first nudge of (`x`, `y`) clear of the labels up, or failing that the least crowded. */
  private clearOf(
    t: TickTime,
    x: number,
    y: number,
    wide: number,
  ): { x: number; y: number } {
    let best = { x: this.inside(x, wide), y };
    let most = -1;
    for (const [i, dx] of LABEL_FEEL.nudgeX.entries()) {
      const spot = {
        x: this.inside(x + dx, wide),
        y: y + (LABEL_FEEL.nudgeY[i] ?? 0),
      };
      const free = this.roomAt(t, spot.x, spot.y, wide);
      if (free >= 1) return spot;
      if (free > most) {
        most = free;
        best = spot;
      }
    }
    return best;
  }

  /** Pulls a label `wide` px across back in from the screen's sides. */
  private inside(x: number, wide: number): number {
    const edge = wide / 2 + LABEL_FEEL.edge;
    if (this.screen < edge * 2) return x;
    return Math.max(edge, Math.min(this.screen - edge, x));
  }

  private retire(index: number): void {
    const [s] = this.shown.splice(index, 1);
    if (s === undefined) return;
    s.text.removeFromParent();
    this.spare.push(s.text);
  }
}
