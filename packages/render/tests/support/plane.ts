import assert from 'node:assert/strict';
import { Container, Graphics, type Rectangle } from 'pixi.js';
import { definePass, unownedPass } from '../../src/index.ts';
import type { Rig } from './host.ts';

/** Record the physical backing, clip and sampling mode on the real filter path. */
export function filterPlane(
  { host }: Rig,
  area: Rectangle,
  kind: 'distant' | 'scene' | 'actor' | 'hat',
) {
  const pass = definePass({
    id: kind,
    plane: kind === 'distant' || kind === 'scene' ? kind : undefined,
    essential: true,
    uniforms: {},
    glsl: 'void main() { finalColor = texture(uTexture, vTextureCoord); }',
    mode: () => 'full',
  });
  const layer = host.stage.addChild(new Container());
  layer.addChild(new Graphics().rect(0, 0, 32, 32).fill(0xffffff));
  const level = host.scope('level');
  const filter = (
    kind === 'hat' || kind === 'scene'
      ? level.own(unownedPass(pass))
      : host.passes.use(pass, level)
  ).filter;
  layer.filterArea = area;
  layer.filters = filter;
  const frames: number[][] = [];
  const samples = new Set<number>();
  const apply = filter.apply.bind(filter);
  filter.apply = function (system, input, output, clear) {
    const { source, frame } = input;
    samples.add(input.uid);
    frames.push([
      frame.width,
      frame.height,
      source.resolution,
      source.pixelWidth,
      source.pixelHeight,
    ]);
    assert.deepEqual(
      [
        source.alphaMode,
        source.style.addressMode,
        source.style.scaleMode,
        source.autoGenerateMipmaps,
      ],
      ['premultiply-alpha-on-upload', 'clamp-to-edge', 'linear', false],
    );
    apply(system, input, output, clear);
  };
  return { layer, filter, frames, samples };
}
