/**
 * bake: a picture drawn once through a pass into a render target its scope
 * keeps, so a recolour (Fury's pony palette) costs one draw instead of a
 * filter every frame.
 */

import {
  type GpuScope,
  type PassHandle,
  type PassRegistry,
  type PassUniforms,
  rebuildGroups,
} from '@kiln/render';
import {
  type ExtractUniformObject,
  Rectangle,
  type RenderOptions,
  type RenderTexture,
  Sprite,
  type Texture,
  type TextureSource,
} from 'pixi.js';

/**
 * What bake draws with: a @kiln/render#RenderHost is one. bake reads
 * `renderer` at every draw and never keeps it, as a recreate brings a new
 * one.
 */
export interface BakeHost {
  readonly renderer: { render(options: RenderOptions): void };
  readonly passes: PassRegistry;
}

/**
 * `src` drawn through `pass` into a render target of src's size that
 * `scope` owns, with `uniforms` over the pass's starting values. The
 * target is drawn now (or once the renderer draws), again after every
 * restore or recreate, and again whenever src's source swaps (a
 * GpuScope.texture shows the placeholder until its group is resident, and
 * again once evicted), so it holds src's current pixels at the mode the
 * pass had when it was drawn. The pass's use, the target and the sprite
 * drawing it end with the scope.
 *
 * For pointwise passes only, `scratch` reserves at least that much filter
 * area. Parts of a skin can then reuse one temporary texture. The output
 * stays at the picture's original size.
 */
export function bake<U extends PassUniforms, P extends string>(
  host: BakeHost,
  scope: GpuScope,
  src: Texture,
  pass: PassHandle<U, P>,
  uniforms: Partial<ExtractUniformObject<U>> = {},
  scratch?: Pick<Texture, 'width' | 'height'>,
): Texture {
  const use = host.passes.use(pass, scope);
  Object.assign(use.uniforms, uniforms);
  const label = `bake:${pass.id}:${src.label ?? 'texture'}`;
  const sprite = new Sprite({ texture: src, label });
  sprite.filters = [use.filter];
  if (scratch !== undefined) {
    use.filter.clipToViewport = false;
    sprite.filterArea = new Rectangle(
      0,
      0,
      Math.max(src.width, scratch.width),
      Math.max(src.height, scratch.height),
    );
  }
  let drawnFrom: TextureSource | null = null;
  const draw = (target: RenderTexture) => {
    drawnFrom = src.source;
    host.renderer.render({ container: sprite, target, clear: true });
  };
  const target = scope.target({
    w: src.width,
    h: src.height,
    label,
    redraw: (target) => {
      // Detached sprites miss the stage rebuild on renderer replacement.
      rebuildGroups(sprite);
      draw(target);
    },
  });
  const follow = () => {
    if (src.source !== drawnFrom) draw(target);
  };
  src.on('update', follow);
  scope.own({
    label: `${label}:sprite`,
    dispose: () => {
      src.off('update', follow);
      sprite.destroy();
    },
  });
  return target;
}
