import { Container, Graphics, Point } from 'pixi.js';
import { ease, type CapsPort } from '../../../../../packages/core/src/index';
import type { RealmId } from '../../sim/content/realms';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { BANNER_PILOT } from '../players/program';
import type { Layout } from '../stage';
import { Pennant } from './sky/pennant';
import { TowPilot } from './sky/pilot';

/** What the banner behind the pelican says. Nobody is buying. */
const ADS = [
  'YOUR AD HERE',
  'EAT AT THE GLUE FACTORY',
  'HI MOM',
  'MARRY ME, BRENDA',
  'FREE ORGANS (USED)',
  'HORSE LAWYER: 555-NEIGH',
  'PLEASE STOP',
  'THIS IS FINE',
  'GEESE: ASK YOUR DOCTOR',
  'LOST: ONE SPLEEN',
  'BRENDA SAID NO',
];
/** Seconds between one bird leaving and the next turning up. */
const QUIET = 17;
/** Seconds a crossing takes. */
const CROSSING = 12;

type Flight =
  | { kind: 'cruise' }
  | { kind: 'reel'; pin: Container; age: number; coil: Graphics }
  | { kind: 'fall'; hole: Container; side: Side; age: number }
  | { kind: 'return'; x: number; y: number; age: number };

const ORIGIN = new Point();
const TAU = 2 * Math.PI;

function ceiling(layout: Layout) {
  return Math.max(layout.sky.bottom, layout.board.bottom);
}

/** Keep the torso clear of both score and nearest attacker on short landscape displays. */
function flyHeight(layout: Layout, y: number) {
  const reach = layout.sky.flightScale * 32;
  return Math.max(ceiling(layout) + reach, Math.min(layout.lane - reach, y));
}

function drum() {
  const coil = new Graphics()
    .circle(0, 0, 13)
    .fill(0xfff3d6)
    .stroke({ width: 2.8, color: 0x251321 })
    .circle(0, 0, 8)
    .stroke({ width: 2.2, color: 0xde433b })
    .circle(0, 0, 4)
    .fill(0x542122)
    .moveTo(7, 7)
    .lineTo(16, 4)
    .lineTo(16, 12)
    .lineTo(8, 12)
    .fill(0xffeadb)
    .stroke({ width: 1.5, color: 0x251321 });
  coil.visible = false;
  coil.label = 'spooled ad';
  return coil;
}

/** Screen-space deliveries. A snag keeps both ends fastened as the camera or phone turns. */
export class Flyby {
  readonly view = new Container({ label: 'pelican express', visible: false });
  /** Reduced motion holds the load in its final travelling pose. */
  motion: CapsPort['motion'] = 'full';
  private readonly art: FuryArt;
  private readonly roll: () => number;
  private readonly rag = new Pennant();
  private readonly hub = new Point();
  private readonly belt = new Point();
  private pilot: TowPilot | null = null;
  private wait = 7;
  private across = -1;
  private dir: Side = 1;
  private flight: Flight = { kind: 'cruise' };

  constructor(art: FuryArt, roll: () => number) {
    this.art = art;
    this.roll = roll;
    this.view.addChild(this.rag.view);
  }

  /** Drop both the old hitch and any borrowed scenery before booking the next flight. */
  book(id: RealmId, level: number, seed: number, stop: number) {
    this.clear();
    this.rag.freight.book(id, level, seed, stop);
  }

  private takeOff() {
    if (!this.pilot) {
      if (this.art.get(BANNER_PILOT).width <= 1) return;
      this.pilot = new TowPilot(this.art);
      this.view.addChild(this.pilot.view);
    }
    this.rag.advert(
      ADS[Math.floor(this.roll() * ADS.length)] ?? 'HI MOM',
      this.art,
    );
    this.dir = this.roll() < 0.5 ? -1 : 1;
    this.across = 0;
  }

  /** Never take an old axle, a ticket or a disappearing horizon into another arena. */
  clear() {
    // A swallowed ad comes back. Only a new flight draws a new sponsor.
    if (this.across >= 0) this.rag.unload();
    this.wait = 7;
    this.across = -1;
    this.view.visible = false;
    this.unsnag();
    this.rag.view.visible = true;
    this.flight = { kind: 'cruise' };
  }

  /** A bare axle seizes the free end of the advertisement. */
  reel(pin: Container) {
    if (this.flight.kind !== 'cruise') return;
    const coil = this.view.addChild(drum());
    this.flight = { kind: 'reel', age: 0, pin, coil };
  }

  private unsnag() {
    const link = this.flight;
    if (link.kind === 'reel' && link.coil.parent === this.view)
      link.coil.destroy({ context: true });
  }

  /** Pin to the moving disc, even if the preceding flight has already left the crop. */
  swallow(hole: Container, side: Side) {
    this.unsnag();
    this.flight = { kind: 'fall', hole, side, age: 0 };
    this.rag.view.visible = true;
  }

  /** Capture the mouth's final position before it disappears. This time the banner comes out first. */
  release(layout: Layout) {
    const link = this.flight;
    if (link.kind !== 'fall') return;
    this.pin(link.hole);
    this.flight = {
      kind: 'return',
      age: 0,
      x: this.hub.x / layout.width,
      y: this.hub.y / layout.height,
    };
    this.dir = link.side === 1 ? -1 : 1;
  }

  /** A replaced weapon must drop its claim on the pilot. */
  sever(hole: Container) {
    if (this.flight.kind === 'fall' && this.flight.hole === hole) this.clear();
  }

  private pin(part: Container) {
    this.view.parent?.toLocal(ORIGIN, part, this.hub);
  }

  /** A snag starts a late flight just beyond the glass. */
  private ready(dt: number) {
    if (this.across < 0) {
      this.wait -= dt;
      if (this.wait <= 0 || this.flight.kind !== 'cruise') this.takeOff();
    }
    this.view.visible = this.across >= 0;
    return this.view.visible;
  }

  private coast(layout: Layout, time: number) {
    const { flightY, flightScale } = layout.sky;
    // Two cutouts can consume the entire strip. Keep flying behind the crop until rotation.
    this.view.renderable =
      this.flight.kind !== 'cruise' ||
      !this.rag.freight.view.visible ||
      layout.lane - ceiling(layout) >= 1;
    const margin = (this.rag.width + 80) * flightScale;
    const lead = this.across * (layout.width + 2 * margin) - margin;
    this.view.position.set(
      this.dir > 0 ? lead : layout.width - lead,
      flightY + Math.sin(time * 1.1) * 4 * flightScale,
    );
    this.view.scale.set(flightScale);
  }

  private harness(
    bird: TowPilot,
    dx: number,
    dy: number,
    pull: number,
    lift = 0,
  ) {
    if (!this.rag.view.visible) return;
    this.view.toLocal(ORIGIN, bird.rump, this.belt);
    const x = this.belt.x,
      y = this.belt.y;
    if (this.flight.kind === 'cruise' && this.rag.freight.view.visible)
      return this.rag.carry(x, y, dx);
    const free = x + dx * (this.rag.width + 33);
    const endX = (this.hub.x - this.view.x) / this.view.scale.x;
    const endY = (this.hub.y - this.view.y) / this.view.scale.y;
    this.rag.stretch(
      x,
      y,
      free + (endX - free) * pull,
      y + dy + (endY - y - dy) * pull,
      lift * pull,
    );
  }

  private flap(
    bird: TowPilot,
    dt: number,
    lean: number,
    panic: number,
    shed = -1,
  ) {
    bird.view.rotation = lean;
    bird.fly(dt, panic, shed);
  }

  private wind(
    bird: TowPilot,
    layout: Layout,
    t: number,
    dt: number,
    coil: Graphics,
  ) {
    const snag = ease.smoothstep(t / 0.44);
    const pull = ease.inQuad((t - 0.53) / 0.58);
    const pop = ease.outCubic((t - 1.27) / 0.47);
    const leave = ease.inQuad((t - 1.65) / 0.87);
    const panic = snag * (1 - ease.smoothstep((t - 1.69) / 0.58));
    const { hub, view } = this;
    const unit = view.scale.y;
    const room = Math.max(0, layout.width - hub.x - 38 * unit);
    const dx = Math.min(room, (this.rag.width + 50) * unit);
    const reach =
      dx * (1 - pull) + 22 * unit * pull + pop * dx + leave * layout.width;
    const yank = (Math.sin(18 * t) * 8 - 14 * Math.sin(Math.PI * pull)) * unit;
    view.x += (hub.x + reach - view.x) * snag;
    view.y += (flyHeight(layout, hub.y - 7 * unit + yank) - view.y) * snag;
    const scale = 0.45 + 0.14 * panic;
    const turn = this.dir + (1 - this.dir) * ease.smoothstep(t / 0.3);
    bird.view.scale.set(-scale * turn, scale);
    this.flap(
      bird,
      dt,
      0.2 * panic + (pull - pop) * 0.89 + TAU * pop,
      panic,
      t - 1.1,
    );
    this.rag.view.visible = t < 1.11;
    const lift = Math.max(0, (ceiling(layout) - hub.y) / unit + 21);
    this.harness(bird, -turn, Math.sin(11 * t) * 9, snag, lift);
    coil.visible = t > 0.44;
    coil.position.set((hub.x - view.x) / unit, (hub.y - view.y) / unit);
    coil.scale.set((0.52 + 0.79 * pull) * ease.outQuad((t - 0.44) / 0.18));
    coil.rotation =
      (Math.min(t, 1.11) - 0.44) * 14 +
      9 * pull +
      1.5 * ease.outCubic((t - 1.11) / 0.38);
  }

  private dive(
    bird: TowPilot,
    layout: Layout,
    t: number,
    dt: number,
    side: Side,
  ) {
    const reach = ease.smoothstep(t / 0.38);
    const fall = ease.smoothstep((t - 0.31) / 0.84);
    const panic = reach * (1 - fall);
    const { view, hub } = this;
    const unit = view.scale.y;
    const head = this.dir - (this.dir + side) * reach;
    const x =
      hub.x -
      side * Math.min(layout.width * 0.44, (this.rag.width + 95) * unit);
    view.x += (x - view.x) * reach;
    const dx = view.x - hub.x,
      dy = view.y - hub.y;
    const turn = -side * fall * 4.4;
    const c = Math.cos(turn),
      s = Math.sin(turn);
    view.position.set(
      hub.x + (dx * c - dy * s) * (1 - fall),
      hub.y +
        (flyHeight(layout, hub.y + dy * c + dx * s * 0.36) - hub.y) *
          (1 - fall),
    );
    const scale = (0.48 + 0.14 * reach) * (1 - fall * fall);
    bird.view.scale.set(-head * scale, scale);
    this.flap(bird, dt, turn - 0.3 * head * panic, panic, t - 0.41);
    this.harness(bird, -head, 0, reach);
    view.visible = t < 1.15;
  }

  private tow(bird: TowPilot, layout: Layout, t: number, dt: number) {
    const lift = ease.outCubic(t / 0.46);
    const appear = ease.outBack((t - 0.029) / 0.25);
    const across = ease.inQuad(t / 2.7);
    const unit = layout.sky.flightScale;
    const distance = layout.width + 143 * unit;
    const wave = 8 * Math.sin(t * 9);
    this.view.x += this.dir * (27 * lift * unit + across * distance);
    this.view.y +=
      (flyHeight(layout, layout.sky.flightY + wave * unit) - this.view.y) *
      lift;
    bird.view.scale.set(this.dir * 0.56 * appear, 0.56 * appear);
    const tumble = this.dir * TAU * lift;
    this.flap(bird, dt, tumble - this.dir * (0.76 + wave * 0.035), 1, t - 0.08);
    this.harness(bird, this.dir * ease.outQuad(t / 0.17), -wave - 9, 0);
  }

  /** The same flight supplies the ad and the pilot through either interruption. */
  update(dt: number, time: number, layout: Layout) {
    if (!this.ready(dt) || !this.pilot) return;
    const bird = this.pilot;
    const link = this.flight;
    if (link.kind === 'cruise') this.across += dt / CROSSING;
    this.rag.print.scale.y = layout.roof ? -1 : 1;
    this.coast(layout, time);
    if (link.kind === 'cruise') {
      bird.view.scale.set(-0.48 * this.dir, 0.48);
      const tug = this.rag.freight.play(
        (this.across - 0.57) * CROSSING,
        this.motion === 'reduced',
      );
      this.view.x -= this.dir * tug * 27 * layout.sky.flightScale;
      this.flap(
        bird,
        dt,
        0.051 * Math.sin(time * 5.6) + this.dir * 0.22 * tug,
        tug,
      );
      this.harness(bird, -this.dir, Math.sin(time * 2.3) * 4, 0);
      if (this.across >= 1) this.end();
      return;
    }
    link.age += dt;
    if (link.kind === 'return') {
      this.view.position.set(layout.width * link.x, layout.height * link.y);
      this.tow(bird, layout, link.age, dt);
      if (link.age >= 2.7) this.end();
      return;
    }
    this.caught(link, bird, dt, layout);
  }

  private caught(
    link: Extract<Flight, { kind: 'reel' | 'fall' }>,
    bird: TowPilot,
    dt: number,
    layout: Layout,
  ) {
    const part = link.kind === 'fall' ? link.hole : link.pin;
    if (part.destroyed) return this.clear();
    this.pin(part);
    if (link.kind === 'fall') this.dive(bird, layout, link.age, dt, link.side);
    else {
      this.wind(bird, layout, link.age, dt, link.coil);
      if (link.age < 2.52) return;
      // The ad stays on the empty axle after its pilot escapes over the horizon.
      link.pin.reparentChild(link.coil);
      this.end();
    }
  }

  private end() {
    this.clear();
    this.wait = QUIET + this.roll() * 10;
  }
}
