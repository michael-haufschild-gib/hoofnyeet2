import { Container, Graphics, Matrix, Point, Sprite } from 'pixi.js';
import { ease, type CapsPort } from '../../../../../packages/core/src/index';
import type { BossActor } from '../../sim/content/bosses';
import type { Enemy, Side } from '../../sim/types/types';
import { stagePin } from '../openers/first/cameo';

// Guests keep their eyes, teeth and tools bright. The last pin, when present,
// is a pocket: a gag normally only glimpsed during recoil springs out of it.
type Fitting = readonly [
  piece: string,
  coat: readonly string[],
  pocket?: string,
];
const OUTFIT: Readonly<Record<BossActor, Fitting>> = {
  baler: ['wheel', ['axle', 'jack', 'hopper', 'mill', 'wheel']],
  jaws: ['false', ['tongue', 'lower', 'upper']],
  piano: ['hammer', ['case', 'lid', 'hand']],
  officeGoose: ['wig', ['seat', 'farFoot', 'belly', 'web', 'wig']],
  mothership: ['pants', ['pump', 'pants', 'udder', 'saucer']],
  reaper: ['blade', ['flipper', 'cloak', 'buoy']],
  lobster: ['crown', ['porcelain', 'ermine', 'pincer', 'crown']],
  turkey: ['hat', ['neck', 'port', 'breast', 'hat', 'starboard']],
  boar: ['spore', ['far', 'tail', 'thigh', 'claw'], 'snout'],
  diva: ['rose', ['skirt', 'farArm', 'pearls', 'sleeve']],
  appendix: ['mitre', ['lid', 'bowl', 'cape', 'mitre']],
  cuckoo: ['hammer', ['far', 'clock', 'wing', 'bells']],
  sun: ['hat', ['slap', 'hat', 'fist']],
  organCart: ['crank', ['caster', 'tub', 'blinders', 'drive', 'crank']],
  floss: ['mitre', ['cassock', 'mitre', 'reel']],
  popcorn: ['straw', ['far', 'tub', 'straw', 'brim', 'near']],
  frostbite: ['ice', ['blade', 'foot', 'ice']],
  blender: ['lid', ['jar', 'brass', 'lid', 'hose']],
  toasterBoss: ['halo', ['chair', 'halo', 'lever', 'hand']],
  shitbeard: ['wig', ['wig', 'china', 'match']],
  maitre: ['heel', ['heel', 'skate', 'tails', 'sleeve']],
  widow: ['veil', ['far', 'lid', 'veil', 'grill', 'mitt']],
  dove: ['plumes', ['gown', 'wing', 'plumes']],
  rites: ['bishop', ['tomb', 'coils', 'tail'], 'coils'],
  blueSun: ['veil', ['salute', 'veil', 'coffin', 'knuckles']],
  rent: ['key', ['gown', 'lock']],
  sugar: ['heel', ['twirl', 'heel', 'spat', 'apple', 'pluck']],
  claw: ['pants', ['booth', 'pants', 'chute', 'grip']],
  postmaster: ['letter', ['uniform', 'pouch', 'stamp'], 'cap'],
  ray: ['shade', ['wrist', 'iron', 'elbow', 'shade']],
  exorcyst: ['bottle', ['reach', 'bellows', 'clutch'], 'bellows'],
  codfish: [
    'fan',
    ['fan', 'pinkie', 'ring', 'long', 'index', 'glove', 'thumb'],
  ],
  chef: ['toque', ['bib', 'toque']],
  granny: ['plate', ['frock', 'chin', 'purse'], 'chin'],
  forceps: ['box', ['tails', 'alto', 'bass', 'shush', 'hush']],
  sphincter: ['trophy', ['flex', 'shorts', 'sling']],
  brenda: ['crown', ['fan', 'brood', 'crown', 'fling']],
};

function whoosh() {
  return new Graphics({ label: 'skid marks' })
    .moveTo(-47, 21)
    .quadraticCurveTo(-71, -23, -5, -57)
    .quadraticCurveTo(-48, -23, -36, 13)
    .closePath()
    .moveTo(48, -11)
    .quadraticCurveTo(63, 30, 3, 54)
    .quadraticCurveTo(42, 25, 38, -6)
    .closePath()
    .fill(0xffd663)
    .stroke({ color: 0x48152f, width: 4, join: 'round' });
}

/** A hinged prop vaults over its owner once, then bounces back onto the moving joint. */
export class Wardrobe extends Container {
  private readonly cloth: readonly Container[];
  private readonly dyed: boolean;
  private readonly paint: Sprite;
  private readonly alternate?: Sprite;
  private readonly pocket?: Container;
  private readonly spin = this.addChild(whoosh());
  private readonly loose = this.addChild(new Sprite());
  private readonly m = new Matrix();
  private readonly from = new Point();
  private readonly home = new Point();
  private readonly turns: number;
  private side: Side = 1;
  private roof = 0;
  private armed = false;
  private since?: number;
  /** A returned egg must arrive before the hat comes off. */
  impact = 0;

  constructor(
    actor: BossActor,
    rig: Container,
    guest: boolean,
    climate: Container | null,
  ) {
    super({ label: 'wardrobe malfunction', visible: false });
    const [item, coat, pocket] = OUTFIT[actor];
    this.cloth = guest
      ? coat.flatMap((joint) => stagePin(rig, joint).children)
      : [climate ?? rig];
    const pin = stagePin(rig, item);
    const paint = climate ? stagePin(climate, 'grill') : pin.children[0];
    if (!(paint instanceof Sprite)) throw new Error('Missing loose ' + item);
    this.paint = paint;
    this.dyed = !guest || this.cloth.includes(paint);
    const other = pin.children[1];
    if (other instanceof Sprite) this.alternate = other;
    if (pocket) this.pocket = stagePin(rig, pocket);
    this.turns =
      item === 'wheel' || item === 'hammer' || item === 'crank' ? 2 : 1;
    this.loose.label = 'loose ' + (climate ? 'grill' : item);
    this.loose.anchor.set(0.5);
  }

  /** Keep guest tint on the cloth, leaving the eyes and props readable. */
  dye(colour: number) {
    for (const piece of this.cloth) piece.tint = colour;
    if (this.dyed) this.loose.tint = colour;
  }

  /** Hide just the region. Captives and live ammunition still need the original joint. */
  private lift(off: boolean) {
    this.paint.renderable = !off;
    if (this.alternate) this.alternate.renderable = !off;
    this.visible = off;
  }

  /** A knockout, a partner's crush or an ordinary landing gives back the entire costume. */
  settle() {
    if (this.visible) this.lift(false);
    this.armed = false;
  }

  // Measure the painted centre, not the hinge. Work in the fighting lane so
  // the heel's squash and the guest's perspective don't also squash the arc.
  private socket(body: Container) {
    const { m, loose, home, pocket } = this;
    const paint = this.alternate?.visible ? this.alternate : this.paint;
    paint.updateLocalTransform();
    m.copyFrom(paint.localTransform);
    for (
      let joint = pocket ?? paint.parent;
      joint && joint !== body;
      joint = joint.parent
    ) {
      joint.updateLocalTransform();
      m.prepend(joint.localTransform);
    }
    loose.texture = paint.texture;
    loose.setFromMatrix(m);
    loose.position.set(0, 0);
    const { width, height } = paint.texture;
    if (pocket) home.set(0, 0);
    else
      home.set((0.5 - paint.anchor.x) * width, (0.5 - paint.anchor.y) * height);
    m.apply(home, home);
    body.updateLocalTransform();
    body.localTransform.apply(home, home);
  }

  private crossed(e: Enemy, time: number) {
    if (this.since !== undefined) return false;
    if (2 * e.hp > e.maxHp) {
      this.armed = true;
      return false;
    }
    return this.armed && time + 1e-7 >= this.impact;
  }

  private spring(lane: Container, e: Enemy, time: number) {
    this.armed = false;
    this.side = e.side;
    this.since = time;
    this.from.copyFrom(this.home);
    const stage = lane.getGlobalTransform(this.m);
    const available = stage.d > 0 ? stage.ty / stage.d : 0;
    this.roof = Math.max(246, Math.min(420, available - 144));
    this.lift(true);
    return time;
  }

  // The arc ends on the current socket, even as the headliner winds up another pitch.
  private toss(body: Container, t: number, span: number) {
    const { side, home, from, loose, spin } = this;
    const arc = 4 * t * (1 - t);
    const clear = ease.smoothstep(arc / 0.66);
    const target = Math.min(122, span * 0.34);
    const x = from.x + (home.x - from.x) * t;
    const y = from.y + (home.y - from.y) * t;
    const edge = target * 0.71;
    const wing = Math.min(
      span - edge - 6,
      Math.max(122 + edge, side * x + 133),
    );
    home.x = x + (side * wing - x) * arc;
    home.y = y - arc * Math.min(235, this.roof + y);
    const edgeNow = loose.width * body.scale.y;
    const size = 1 + clear * (target / Math.max(1, edgeNow) - 1);
    loose.scale.x *= size;
    loose.scale.y *= size;
    loose.rotation += side * t * Math.PI * 2 * this.turns;
    spin.visible = true;
    spin.rotation = side * (t * 5 - 0.7);
    spin.scale.set((target / 100 / body.scale.y) * clear);
  }

  private land(t: number, reduced: boolean) {
    const hop = 4 * t * (1 - t);
    this.home.y -= hop * (reduced ? 10 : 21);
    this.loose.rotation += this.side * hop * (reduced ? 0.15 : 0.43);
    this.spin.visible = false;
  }

  private pose(body: Container, t: number, span: number, reduced: boolean) {
    const flight = reduced ? 0 : 0.65;
    const bounce = reduced ? 0.39 : 0.19;
    if (t >= flight + bounce || this.side * body.x < 74) return this.settle();
    if (t < flight) this.toss(body, t / flight, span);
    else this.land((t - flight) / bounce, reduced);
    if (this.pocket) {
      const emerge = ease.smoothstep(Math.min(t, flight + bounce - t) / 0.085);
      this.loose.scale.x *= emerge;
      this.loose.scale.y *= emerge;
    }
    body.localTransform.applyInverse(this.home, this.position);
  }

  /** A late first draw, a held fatal swing or another frame below half grants no extra flight. @hot */
  play(e: Enemy, time: number, span: number, motion: CapsPort['motion']) {
    const body = this.parent;
    if (!body?.parent || e.hp <= 0) return this.settle();
    if (!this.visible && !this.crossed(e, time)) return;
    this.socket(body);
    const t = time - (this.since ?? this.spring(body.parent, e, time));
    this.pose(body, t, span, motion === 'reduced');
  }
}
