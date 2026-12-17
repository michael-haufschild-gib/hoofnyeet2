/**
 * Layers: the named containers a game draws into, in draw order under the
 * host's stage, and the debug check that gameplay layers draw no picture
 * before it is resident.
 */

import { Container, Texture } from 'pixi.js';

/** The named layers of a game's scene. */
export interface Layers<N extends string> {
  /** The layer named `name`. */
  get(name: N): Container;
  /** Every layer's name, in draw order. */
  readonly names: readonly N[];
}

/** What a set of layers is made with. */
export interface LayerOptions<N extends string> {
  /**
   * Layers that draw play (fighters, hazards, telegraphs): with the host's
   * debug on, render() throws when one of them would draw a picture whose
   * group is not resident yet.
   */
  readonly gameplay?: readonly N[];
}

/** The layer set behind RenderHost.layers, owned by the game scope. */
export class LayerSet<N extends string> implements Layers<N> {
  /** What live() shows for the set. */
  readonly label = 'layers';
  readonly names: readonly N[];
  private readonly byName = new Map<N, Container>();
  private readonly gameplay: readonly Container[];
  private readonly roots: Container[] = [];
  private gone = false;

  /**
   * Containers for `names` added to `stage` in order. A name with a slash
   * is a child of the layer before its last slash ('world/actors' goes in
   * 'world'), which must come earlier; names are unique. Each container's
   * label is its name.
   */
  constructor(stage: Container, names: readonly N[], o: LayerOptions<N>) {
    this.names = names;
    for (const name of names) {
      if (this.byName.has(name))
        throw new Error(
          `[AGENT FIX]: layer ${name} is named twice; give each layer one name.`,
        );
      const layer = new Container({ label: name });
      this.parentOf(name, stage).addChild(layer);
      if (!name.includes('/')) this.roots.push(layer);
      this.byName.set(name, layer);
    }
    this.gameplay = (o.gameplay ?? []).map((name) => this.get(name));
  }

  get(name: N): Container {
    const layer = this.byName.get(name);
    if (layer === undefined)
      throw new Error(
        `[AGENT FIX]: there is no layer ${name}; the layers are ${this.names.join(', ')}.`,
      );
    return layer;
  }

  /** True until the game scope ended. */
  get live(): boolean {
    return !this.gone;
  }

  /**
   * Throws an [AGENT FIX] Error when a shown sprite in a gameplay layer
   * draws a placeholder: a texture on Texture.EMPTY's source that is not
   * Texture.EMPTY itself, as a picture's texture is until its group is
   * resident.
   */
  checkResident(): void {
    for (const layer of this.gameplay) {
      const label = placeholderIn(layer);
      if (label !== null)
        throw new Error(
          `[AGENT FIX]: gameplay layer ${layer.label} draws ${label} before its group is resident. Make the level's gameplay groups resident (uploads.group(group, { loader: true })) before play starts.`,
        );
    }
  }

  /** Takes the layers off the stage and frees them; what was drawn in them stays its owners'. */
  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    for (const root of this.roots) root.removeFromParent();
    for (const layer of this.byName.values()) {
      layer.removeChildren();
      layer.destroy();
    }
    this.byName.clear();
  }

  private parentOf(name: N, stage: Container): Container {
    const slash = name.lastIndexOf('/');
    if (slash < 0) return stage;
    const parent = name.slice(0, slash);
    for (const [known, layer] of this.byName)
      if (known === parent) return layer;
    throw new Error(
      `[AGENT FIX]: layer ${name} needs its parent layer ${parent} listed before it.`,
    );
  }
}

/** The label of the first placeholder a shown node under `node` draws, or null. */
function placeholderIn(node: Container): string | null {
  if (!node.visible || !node.renderable) return null;
  const texture: unknown = Reflect.get(node, 'texture');
  if (
    texture instanceof Texture &&
    texture !== Texture.EMPTY &&
    texture.source === Texture.EMPTY.source
  )
    return texture.label ?? 'a picture';
  for (const child of node.children) {
    const found = placeholderIn(child);
    if (found !== null) return found;
  }
  return null;
}
