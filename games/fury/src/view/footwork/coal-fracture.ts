import { Container, Graphics, MeshSimple, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';

// Uneven seams, joined edge-for-edge until the shock gives each piece its own velocity.
const GRID = [
  0, 0, 0.37, 0, 0.69, 0, 1, 0, 0, 0.32, 0.3, 0.26, 0.56, 0.42, 1, 0.29, 0,
  0.72, 0.43, 0.71, 0.72, 0.56, 1, 0.68, 0, 1, 0.24, 1, 0.64, 1, 1, 1,
];

function crust(texture: Texture) {
  const uvs = new Float32Array(72);
  const indices = new Uint32Array(54);
  for (let i = 0; i < 9; i++) {
    const a = i * 4;
    const corner = i + Math.floor(i / 3);
    let j = i * 8;
    for (const k of [corner, corner + 1, corner + 5, corner + 4]) {
      uvs[j++] = GRID[k * 2] ?? 0;
      uvs[j++] = GRID[k * 2 + 1] ?? 0;
    }
    indices.set([a, a + 1, a + 2, a, a + 2, a + 3], i * 6);
  }
  const skin = new MeshSimple({
    texture,
    vertices: new Float32Array(72),
    uvs,
    indices,
    label: 'cracked coal',
  });
  skin.autoUpdate = false;
  const { geometry } = skin;
  geometry.batchMode = 'batch';
  skin.once('destroyed', () => geometry.destroy(true));
  return skin;
}

function embers() {
  const ink = new Graphics({ label: 'magma seams' });
  ink.context.batchMode = 'batch';
  for (const [width, color] of [
    [5, 0xe84610],
    [1.8, 0xffdc58],
  ] as const) {
    ink
      .moveTo(-17, -35)
      .lineTo(-20, -24)
      .lineTo(6, -8)
      .lineTo(22, 6)
      .lineTo(-7, 21)
      .lineTo(-12, 30)
      .moveTo(-20, -24)
      .lineTo(-7, 21)
      .moveTo(6, -8)
      .lineTo(27, -15)
      .stroke({ width, color, join: 'round', cap: 'round' });
  }
  return ink;
}

/** Each fragment leaves the same silhouette on its own short ballistic arc. @hot */
function scatter(
  skin: MeshSimple,
  i: number,
  t: number,
  split: number,
  ground: number,
) {
  const uv = skin.geometry.uvs;
  const p = skin.geometry.positions;
  const k = i * 8;
  const col = (i % 3) - 1;
  const row = Math.floor(i / 3) - 1;
  const cx = ((uv[k] ?? 0) + (uv[k + 4] ?? 0) - 1) * 50;
  const cy = ((uv[k + 1] ?? 0) + (uv[k + 5] ?? 0) - 1) * 50;
  const u = ease.linear((t - 0.038 * ((i * 5) % 4)) / 0.36);
  const angle = (i % 2 === 0 ? -1 : 1) * u * (1.47 + i * 0.51);
  const size = 1 - 0.64 * ease.smoothstep(u * 1.6) - 0.24 * ease.inQuad(u);
  const a = Math.cos(angle) * size;
  const b = Math.sin(angle) * size;
  const x = cx + split * col * 1.2 + (col * 34 + ((i * 7) % 17) - 8) * u;
  const y =
    cy +
    split * row * 1.2 +
    (ground - cy) * u * u -
    (102 - 38 * row) * u * (1 - u);
  for (let j = k; j < k + 8; j += 2) {
    const dx = ((uv[j] ?? 0) - 0.5) * 100 - cx;
    const dy = ((uv[j + 1] ?? 0) - 0.5) * 100 - cy;
    p[j] = x + dx * a - dy * b;
    p[j + 1] = y + dy * a + dx * b;
  }
}

/** One projected actor. A hot rim preserves its actual outline while a nine-piece mesh breaks it apart. */
export class CoalBody extends Container {
  private readonly skin;
  private readonly chef;
  private readonly rim;
  private readonly flame;
  private readonly cracks;
  private readonly delay;
  private readonly tilt;
  private readonly spare;
  private anchorX = 0;
  private anchorY = 0;
  private tall = 0;
  private measured = false;
  private open = -1;
  private fall = -1;

  constructor(art: FuryArt, index: number, role: 'guest' | 'cook' = 'guest') {
    super({
      label: role === 'cook' ? 'blackened boar' : 'scorched guest',
      visible: false,
    });
    this.chef = role === 'cook';
    this.delay = 0.82 + ((index * 3) % 7) * 0.026;
    this.tilt = index % 2 === 0 ? -1 : 1;
    this.spare = art.cutout('bunker', 6);
    this.flame = stuntProp(art, 'rotisserie', this, 3, 160, 'inferno');
    this.flame.anchor.set(0.5, 0.87);
    this.flame.y = 42;
    this.rim = this.addChild(new Sprite(this.spare));
    this.rim.anchor.set(0.5);
    this.rim.tint = 0xff751f;
    this.rim.setSize(108);
    this.skin = this.addChild(crust(this.spare));
    this.cracks = this.addChild(embers());
  }

  /** Only the picture is borrowed. Never reparent a living or surviving actor. */
  place(x: number, y: number, tall: number, image: Texture | undefined) {
    this.anchorX = x;
    this.anchorY = y;
    this.tall = tall;
    this.measured = false;
    const texture = image && image.width > 1 ? image : Texture.EMPTY;
    this.skin.visible = texture !== Texture.EMPTY;
    this.rim.texture = this.skin.texture = texture;
    this.rim.setSize(108, 108);
  }

  /** Drop references before the loader releases the old stop. */
  clear() {
    this.visible = false;
    this.rim.texture = this.skin.texture = this.spare;
  }

  /** Normalize the actual contact once against its first camera, then follow device rotation. @hot */
  contact(width: number, height: number, age: number) {
    if (!this.measured) {
      this.anchorX /= width;
      this.anchorY /= height;
      this.tall /= Math.min(width, height);
      this.measured = true;
    }
    this.perform(
      this.anchorX * width,
      this.anchorY * height,
      Math.min(
        this.tall * Math.min(width, height),
        1.16 * height * (1 - this.anchorY),
      ),
      age,
      height,
    );
  }

  /** A held pose reuses the vertex buffer until a new seam actually opens. @hot */
  private split(age: number, ground: number) {
    const gap = ease.smoothstep((age - 0.23) / 0.28);
    const fall = Math.max(0, age - this.delay);
    if (this.open === gap && this.fall === fall && fall === 0) return;
    this.open = gap;
    this.fall = fall;
    for (let i = 0; i < 9; i++) scatter(this.skin, i, fall, gap, ground);
    this.skin.geometry.getBuffer('aPosition').update();
  }

  /** A glancing flame licks the strike, leaving the live fighter to recoil. @hot */
  private singe(x: number, y: number, tall: number, age: number) {
    this.visible = age >= 0 && age < 0.24;
    if (!this.visible) return;
    const u = age / 0.24;
    this.position.set(x, y);
    this.scale.set(Math.min(0.64, tall / 143));
    this.rotation = 0;
    this.alpha = 1 - ease.inQuad(u);
    this.rim.visible = false;
    this.flame.visible = this.cracks.visible = true;
    this.flame.scale.x = this.tilt * (0.75 + 0.26 * u);
    this.flame.height = 91 + 64 * ease.outQuad(u);
    this.flame.rotation = this.tilt * (0.28 * u - 0.12);
    this.flame.alpha = this.cracks.alpha = 1;
    this.cracks.scale.set(0.71 + 0.56 * u);
  }

  /** The recoil settles long before the crumble. A hitch can land directly on either pose. @hot */
  perform(x: number, y: number, tall: number, age: number, height: number) {
    if (!this.skin.visible) return this.singe(x, y, tall, age);
    const fall = age - this.delay;
    const u = ease.linear(age / 0.42);
    const hop = 4 * u * (1 - u);
    const size = Math.max(1, tall);
    const aspect =
      this.skin.texture.width / Math.max(1, this.skin.texture.height);
    this.visible = fall < 0.6;
    if (!this.visible) return;
    this.position.set(x + this.tilt * size * 0.14 * hop, y - size * 0.32 * hop);
    this.scale.set(
      (size / 100) * Math.min(1.36, Math.max(0.65, aspect)),
      size / 100,
    );
    this.rotation = this.tilt * hop * 0.16;
    this.alpha = 1 - ease.smoothstep((fall - 0.37) / 0.23);
    this.flame.visible = age >= 0 && age < 0.5;
    this.flame.scale.x = this.tilt * (this.chef ? 0.97 : 1.09 + 0.34 * hop);
    this.flame.height = this.chef ? 133 - 28 * hop : 134 + 57 * hop;
    this.flame.rotation =
      -0.14 * this.tilt + 0.12 * Math.sin(12 * age + this.tilt);
    this.flame.alpha = 1 - ease.smoothstep((age - 0.28) / 0.22);
    this.rim.visible = age >= 0 && fall < 0.065;
    this.rim.alpha = 1 - ease.smoothstep(fall / 0.065);
    this.skin.tint = age < 0 ? 0xffffff : 0x392539;
    this.cracks.visible = age > 0.2 && fall < 0.065;
    this.cracks.scale.set(ease.outCubic((age - 0.2) / 0.27));
    this.cracks.alpha = this.rim.alpha;
    this.split(age, Math.max(41, ((height * 0.92 - y) * 100) / size));
  }
}
