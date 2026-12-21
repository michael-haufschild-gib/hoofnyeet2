import { Container, type RenderTexture, Sprite, Texture } from 'pixi.js';
import type {
  GpuScope,
  RenderHost,
} from '../../../../../packages/render/src/index';
import { SHOULDER } from './running-lane';
import { terrainGraphic } from './terrain';
import type { Layout } from '../stage';
import type { RealmId } from '../../sim/content/realms';
import type { FuryArt } from '../art';
import { looseParts, type LoosePart } from './paving/verge';
import { tourPrints } from './paving/index';

/** Width of one terrain print, which repeats along the track. */
const TILE = 1024;
const DEPTH = 360;
/** Texels per world unit in a print. */
const PRINT_RESOLUTION = 1.5;

/** What the track is printed with: the page's render host, whose level scope keeps the prints. */
export type GroundHost = Pick<RenderHost, 'renderer' | 'scope'>;

/** The track and its verge: a printed strip tiled under everyone's feet. */
export class Ground {
  readonly view = new Container();
  private readonly tiles: Sprite[] = [];
  private readonly host: GroundHost;
  private readonly art: Pick<FuryArt, 'common'>;
  private current: { id: RealmId; level: number; scope: GpuScope } | null =
    null;
  private texture = Texture.EMPTY;
  private first = 0;
  private count = 0;
  private loose: {
    sprite: Sprite;
    seat: LoosePart;
  } | null = null;
  private flight = 0;

  constructor(host: GroundHost, art: Pick<FuryArt, 'common'>) {
    this.host = host;
    this.art = art;
    this.view.y = -SHOULDER;
  }

  /** Prints world `id`'s tile into `target`, PRINT_RESOLUTION texels a world unit. */
  private paint(id: RealmId, level: number, target: RenderTexture) {
    const graphic = terrainGraphic(id, level);
    graphic.scale.set(PRINT_RESOLUTION);
    this.host.renderer.render({ container: graphic, target, clear: true });
    graphic.destroy();
  }

  /** Only the sky fades across a crossing. The old track can go once all tiles show the new print. */
  setRealm(id: RealmId, level = 0) {
    if (id === this.current?.id && level === this.current.level) return;
    const scope = this.host.scope('level').child('ground');
    const target = scope.target({
      w: TILE * PRINT_RESOLUTION,
      h: DEPTH * PRINT_RESOLUTION,
      label: `ground:${id}`,
      redraw: (target) => this.paint(id, level, target),
    });
    const { frame, source } = target;
    this.dispose();
    this.texture = new Texture({
      source,
      frame,
      orig: frame,
      trim: frame.clone(),
      dynamic: true,
    });
    for (const tile of this.tiles) tile.texture = this.texture;
    this.current = { id, level, scope };
    this.loose?.sprite.destroy();
    this.loose = null;
    this.flight = 0;
    const seat = tourPrints[level] ? undefined : looseParts[id];
    if (seat) {
      const sprite = this.view.addChild(new Sprite(this.art.common(seat.art)));
      sprite.anchor.set(0.5);
      sprite.setSize(seat.width, seat.height);
      this.loose = { sprite, seat };
      this.pose(0);
    }
  }

  /** Nearby landings can toss a loose item, never restart it in mid-air. */
  jolt(x: number) {
    if (
      this.loose &&
      Math.abs(x - this.view.x - this.loose.seat.x) < 140 &&
      this.flight === 0
    )
      this.flight = 0.48;
  }

  /** A short hop and a smaller rebound, then the exact printed seat again. */
  private pose(dt: number) {
    if (!this.loose) return;
    const { seat, sprite } = this.loose;
    this.flight = Math.max(0, this.flight - dt);
    const rebound = this.flight <= 0.16;
    const t = rebound ? this.flight / 0.16 : (this.flight - 0.16) / 0.32;
    const lift = t * (1 - t) * (rebound ? 10 : 44);
    const tilt = lift * Math.sign(seat.x);
    sprite.position.set(seat.x + tilt * 0.42, seat.y - seat.rise - lift);
    sprite.rotation = seat.tilt + tilt * (0.06 * t - 0.02);
  }

  /** Omit rows covered by the solid portrait controls, leaving the full print for a flip or tear. */
  fit(layout: Layout, warped: boolean) {
    if (!this.current) return;
    const { portrait, roof, width, play, ground, zoom } = layout;
    // At these sizes recoil lifts the strip by <12 units and roll adds <10 at
    // the corners. Leave 32 units for both, raster rounding and the verge.
    const cropped =
      portrait &&
      !roof &&
      !warped &&
      width <= 1920 &&
      zoom >= 0.4 &&
      zoom <= 2.5;
    const depth = cropped ? (play - ground) / zoom + SHOULDER + 32 : DEPTH;
    const bottom = Math.min(
      this.texture.orig.height,
      Math.ceil(depth * PRINT_RESOLUTION),
    );
    if (bottom === this.texture.frame.height) return;
    this.texture.frame.height = bottom;
    this.texture.trim.height = bottom;
    this.texture.update();
  }

  /** Tiles the strip across `half` world units either side of the pony. */
  update(half: number, scroll: number, dt: number) {
    if (this.flight > 0) this.pose(dt);
    this.view.x = -scroll;
    const first = Math.floor((scroll - half) / TILE);
    // A crossing needs one spare strip. Keep its batch intact through wraps.
    const count = Math.ceil((2 * half) / TILE) + 1;
    if (this.first === first && this.count === count) return;
    this.first = first;
    this.count = count;
    while (this.tiles.length < count) {
      const tile = new Sprite(this.texture);
      tile.setSize(TILE + 1, DEPTH);
      this.tiles.push(tile);
      this.view.addChildAt(tile, this.tiles.length - 1);
    }
    let index = 0;
    for (const tile of this.tiles) {
      tile.visible = index < count;
      tile.x = (first + index) * TILE;
      index++;
    }
  }

  /** Frees the current strip. */
  dispose() {
    if (!this.current) return;
    this.texture.destroy();
    this.current.scope.dispose();
    this.current = null;
  }
}
