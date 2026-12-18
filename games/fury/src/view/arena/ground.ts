import { Container, type RenderTexture, Sprite, Texture } from 'pixi.js';
import type {
  GpuScope,
  RenderHost,
} from '../../../../../packages/render/src/index';
import { SHOULDER } from './running-lane';
import { terrainGraphic } from './terrain';
import type { RealmId } from '../../sim/content/realms';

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
  private readonly prints = new Map<RealmId, Texture>();
  private readonly host: GroundHost;
  private readonly scope: GpuScope;
  private texture = Texture.EMPTY;

  constructor(host: GroundHost) {
    this.host = host;
    this.scope = host.scope('level').child('ground');
    this.view.y = -SHOULDER;
  }

  /** The print of world `id`, made the first time it is laid and printed again after a lost context. */
  private print(id: RealmId) {
    const known = this.prints.get(id);
    if (known) return known;
    const texture = this.scope.target({
      w: TILE * PRINT_RESOLUTION,
      h: DEPTH * PRINT_RESOLUTION,
      label: `ground:${id}`,
      redraw: (target) => this.paint(id, target),
    });
    this.prints.set(id, texture);
    return texture;
  }

  /** Prints world `id`'s tile into `target`, PRINT_RESOLUTION texels a world unit. */
  private paint(id: RealmId, target: RenderTexture) {
    const graphic = terrainGraphic(id);
    graphic.scale.set(PRINT_RESOLUTION);
    this.host.renderer.render({ container: graphic, target, clear: true });
    graphic.destroy();
  }

  /** Lays the track of a world. */
  setRealm(id: RealmId) {
    this.texture = this.print(id);
    for (const tile of this.tiles) tile.texture = this.texture;
  }

  /** Tiles the strip across `half` world units either side of the pony. */
  update(half: number, scroll: number) {
    const count = Math.ceil((half * 2) / TILE) + 2;
    while (this.tiles.length < count) {
      const tile = new Sprite(this.texture);
      this.tiles.push(tile);
      this.view.addChild(tile);
    }
    const shift = ((scroll % TILE) + TILE) % TILE;
    const first = -Math.ceil(half / TILE) - 1;
    this.tiles.forEach((tile, index) => {
      tile.visible = index < count;
      tile.position.set((first + index) * TILE - shift + TILE, 0);
      tile.setSize(TILE + 1, DEPTH);
    });
  }

  /** Frees every printed strip. */
  dispose() {
    this.scope.dispose();
    this.prints.clear();
  }
}
