/**
 * ParallaxBackdrop: the scenery behind play as strips, each an existing
 * picture repeated sideways or a pass painting the strip, moved by depth
 * from the scroll and by drift and sway from the frame's time.
 */

import type { Signal, Tier } from '@kiln/core';
import { Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import type { Pass } from '../passes.ts';
import type { GpuScope } from '../scope.ts';

/** A slow loop a strip makes on its own: px across and px up and down, seconds a loop. */
export interface ParallaxSway {
  readonly x: number;
  readonly y: number;
  readonly period: number;
}

/**
 * The uniforms of a pass that paints a strip, declared in its GLSL as
 * `uniform float uTime;` and `uniform float uScroll;`. Every frame the
 * backdrop writes uTime, the frame's time in seconds, and uScroll, how far
 * the strip has moved right in px.
 */
export type ParallaxUniforms = {
  uTime: { value: number; type: 'f32' };
  uScroll: { value: number; type: 'f32' };
};

/** One strip of a backdrop. Units: px, seconds. */
export interface ParallaxLayer {
  /**
   * What fills the strip: a picture (a GpuScope texture) repeated
   * sideways, or a pass from RenderHost.passes.use that paints it.
   */
  readonly fill: Texture | Pass<ParallaxUniforms>;
  /**
   * Share of the scroll the strip follows: 0 stays put (a sky), 1 moves
   * with the world, between is behind it.
   */
  readonly depth: number;
  /** Height as a share of the view's (default 1); a picture keeps its aspect. */
  readonly height?: number;
  /** Where the bottom edge sits, as a share of the view's height from the top (default 1). */
  readonly bottom?: number;
  /** px a second the strip moves left on its own (clouds), whatever the scroll. */
  readonly drift?: number;
  readonly sway?: ParallaxSway;
  /** The cheapest quality tier that still draws the strip (default 3, every tier). */
  readonly lastTier?: Tier;
}

/** What a backdrop is made with. */
export interface ParallaxOptions {
  /** Strips in draw order, farthest first. */
  readonly layers: readonly ParallaxLayer[];
  /** RenderHost.quality: strips past their lastTier hide. */
  readonly quality: Signal<Tier>;
  /** The view's size in px; resize() changes it. */
  readonly width: number;
  readonly height: number;
}

/** A layer's placement with its defaults filled in; omega is the sway's radians a second. */
interface Placement {
  readonly depth: number;
  readonly drift: number;
  readonly height: number;
  readonly bottom: number;
  readonly swayX: number;
  readonly swayY: number;
  readonly omega: number;
  readonly lastTier: Tier;
}

/** A strip: its placement and the sprite that draws it. */
type Strip = Placement &
  (
    | { readonly picture: Texture; readonly sprite: TilingSprite }
    | { readonly pass: Pass<ParallaxUniforms>; readonly sprite: Sprite }
  );

/** A full turn in radians. */
const TURN = Math.PI * 2;

/**
 * A backdrop of strips in `view`, owned by `scope`: its end destroys the
 * sprites, never the pictures or passes they draw. frame() places every
 * strip from the scroll and the frame's time alone, so any frame rate over
 * the same scroll draws the same, and allocates nothing. A strip hides
 * while its picture is a placeholder (its group not resident), while its
 * pass is 'off', and at tiers past its lastTier.
 */
export class ParallaxBackdrop {
  readonly label = 'parallax';
  /** Add it to a layer behind play. */
  readonly view = new Container({ label: 'parallax' });
  private readonly strips: readonly Strip[];
  private readonly quality: Signal<Tier>;
  private viewH = 0;

  constructor(scope: GpuScope, o: ParallaxOptions) {
    this.quality = o.quality;
    this.strips = o.layers.map((layer) => strip(layer));
    for (const s of this.strips) this.view.addChild(s.sprite);
    this.resize(o.width, o.height);
    scope.own(this);
  }

  /** Fits every strip to a view of `width` × `height` px. */
  resize(width: number, height: number): void {
    this.viewH = height;
    for (const s of this.strips) s.sprite.setSize(width, s.height * height);
  }

  /**
   * Places every strip for a frame. `x` is how far the world is drawn
   * right of its rest, in px: the camera's sway less the distance
   * travelled (camera.swayX(alpha) - travelled), so a strip at depth d
   * moves d × x. `time` is the frame's clock in seconds, never the beat:
   * drift and sway follow it.
   * @hot
   */
  frame(x: number, time: number): void {
    const tier = this.quality.get();
    for (let i = 0; i < this.strips.length; i += 1) {
      const s = this.strips[i];
      if (s === undefined) continue;
      const phase = s.omega * time;
      const shift = s.depth * x - s.drift * time + s.swayX * Math.sin(phase);
      s.sprite.y =
        s.bottom * this.viewH - s.sprite.height + s.swayY * Math.cos(phase);
      const shown = tier <= s.lastTier;
      if ('picture' in s) {
        const scale = s.sprite.height / s.picture.height;
        const tile = s.picture.width * scale;
        s.sprite.visible = shown && s.picture.source !== Texture.EMPTY.source;
        s.sprite.tileScale.set(scale);
        s.sprite.tilePosition.x = shift - Math.floor(shift / tile) * tile;
      } else {
        s.sprite.visible = shown && s.pass.mode !== 'off';
        s.pass.uniforms.uTime = time;
        s.pass.uniforms.uScroll = shift;
      }
    }
  }

  /** Destroys the strips' sprites, for the scope that owns the backdrop. */
  dispose(): void {
    this.view.destroy({ children: true });
  }
}

/** The strip of `layer`, checked, its defaults filled in. */
function strip(layer: ParallaxLayer): Strip {
  const height = layer.height ?? 1;
  if (!(height > 0))
    throw new RangeError(
      `[AGENT FIX]: a parallax layer's height is a share of the view above 0, not ${height}.`,
    );
  const sway = layer.sway ?? { x: 0, y: 0, period: 1 };
  if (!(sway.period > 0))
    throw new RangeError(
      `[AGENT FIX]: a parallax sway's period is seconds above 0, not ${sway.period}.`,
    );
  const place: Placement = {
    depth: layer.depth,
    drift: layer.drift ?? 0,
    height,
    bottom: layer.bottom ?? 1,
    swayX: sway.x,
    swayY: sway.y,
    omega: TURN / sway.period,
    lastTier: layer.lastTier ?? 3,
  };
  const fill = layer.fill;
  if (fill instanceof Texture)
    return {
      ...place,
      picture: fill,
      sprite: new TilingSprite({ texture: fill }),
    };
  const sprite = new Sprite(Texture.WHITE);
  sprite.filters = [fill.filter];
  return { ...place, pass: fill, sprite };
}
