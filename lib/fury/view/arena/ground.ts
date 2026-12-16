import { Container, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import { SHOULDER } from '../../../game/art/running-lane';
import { terrainGraphic } from '../../../game/art/terrain';
import type { RealmId } from '../../realms';

/** Width of one terrain print, which repeats along the track. */
const TILE = 1024;
const DEPTH = 360;

/** The track and its verge: a printed strip tiled under everyone's feet. */
export class Ground {
  readonly view = new Container();
  private readonly tiles: Sprite[] = [];
  private readonly prints = new Map<RealmId, Texture>();
  private readonly renderer: Renderer;
  private texture = Texture.EMPTY;

  constructor(renderer: Renderer) {
    this.renderer = renderer;
    this.view.y = -SHOULDER;
  }

  private print(id: RealmId) {
    const known = this.prints.get(id);
    if (known) return known;
    const graphic = terrainGraphic(id);
    const texture = this.renderer.generateTexture({
      target: graphic,
      frame: new Rectangle(0, 0, TILE, DEPTH),
      resolution: 1.5,
    });
    graphic.destroy();
    this.prints.set(id, texture);
    return texture;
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
    for (const texture of this.prints.values()) texture.destroy(true);
    this.prints.clear();
  }
}
