/**
 * Atlases: named frames of one sheet picture, each a Texture that follows
 * the sheet when its picture becomes resident or is evicted, after
 * quarry:lib/game/renderer/atlas.ts.
 */

import { Rectangle, Texture } from 'pixi.js';

/**
 * A frame of a sheet, px from the sheet's top left. A frame packed smaller
 * than it is drawn gives its drawn size as logicalW and logicalH: sprites,
 * filters and sockets see that size (Texture.orig), the UVs the packed one.
 */
export interface AtlasFrame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly logicalW?: number;
  readonly logicalH?: number;
}

/**
 * Frames of `keys` in a grid of `cell` px squares, `columns` to a row,
 * left to right then top to bottom (the layout of Fury's face and costume
 * sheets).
 */
export function gridFrames<K extends string>(
  keys: readonly K[],
  cell: number,
  columns: number,
): Map<K, AtlasFrame> {
  if (!Number.isSafeInteger(columns) || columns < 1)
    throw new RangeError(
      `[AGENT FIX]: a grid has at least 1 column, not ${columns}.`,
    );
  const frames = new Map<K, AtlasFrame>();
  for (const [i, key] of keys.entries())
    frames.set(key, {
      x: (i % columns) * cell,
      y: Math.floor(i / columns) * cell,
      w: cell,
      h: cell,
    });
  return frames;
}

/**
 * Named frames of one sheet. Each frame is one Texture for the atlas's
 * life; when the sheet's source changes (GpuScope.texture swaps a picture
 * in when its group is resident, the placeholder back when evicted) every
 * frame follows. destroy() frees the frames, never the sheet.
 */
export class Atlas<K extends string> {
  private readonly sheet: Texture;
  private readonly frames = new Map<K, Texture>();
  private readonly follow = () => this.followSheet();

  /** Frames of `sheet` from `frames`: a gridFrames map, or entries of frame data. */
  constructor(sheet: Texture, frames: Iterable<readonly [K, AtlasFrame]>) {
    this.sheet = sheet;
    for (const [key, f] of frames) {
      const orig =
        f.logicalW === undefined || f.logicalH === undefined
          ? undefined
          : new Rectangle(0, 0, f.logicalW, f.logicalH);
      this.frames.set(
        key,
        new Texture({
          source: sheet.source,
          frame: new Rectangle(
            sheet.frame.x + f.x,
            sheet.frame.y + f.y,
            f.w,
            f.h,
          ),
          orig,
          label: key,
          dynamic: true,
        }),
      );
    }
    sheet.on('update', this.follow);
  }

  /** The keys, in the order the frames were given. */
  get keys(): K[] {
    return [...this.frames.keys()];
  }

  /** The texture of frame `key`; an [AGENT FIX] Error for a key the atlas lacks. */
  frame(key: K): Texture {
    const texture = this.frames.get(key);
    if (texture === undefined)
      throw new Error(
        `[AGENT FIX]: the atlas of ${this.sheet.label ?? 'this sheet'} has no frame ${key}; its frames are ${this.keys.join(', ')}.`,
      );
    return texture;
  }

  /** Frees every frame (never the sheet or its source) and stops following the sheet. */
  destroy(): void {
    this.sheet.off('update', this.follow);
    for (const texture of this.frames.values()) texture.destroy(false);
    this.frames.clear();
  }

  private followSheet(): void {
    for (const texture of this.frames.values()) {
      texture.source = this.sheet.source;
      texture.update();
    }
  }
}
