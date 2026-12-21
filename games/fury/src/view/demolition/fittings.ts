import { Container, Graphics } from 'pixi.js';
import type { DemolitionTarget } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';
import { pictureOf } from '../gear/acts';
import { ScrapArc } from './flights';
import { scrapJoint, type BreakingShell, type ScrapCell } from './panels';

type Hardware =
  | 'wheel'
  | 'door'
  | 'nozzle'
  | 'wing'
  | 'flap'
  | 'ring'
  | 'flag'
  | 'shell'
  | 'key'
  | 'crust'
  | 'button'
  | 'screen';

type Part = readonly [
  type: Hardware,
  cell: 3 | 4,
  x: number,
  y: number,
  size: number,
  appear: number,
  release: number,
];

const FITTINGS: Record<DemolitionTarget, readonly Part[]> = {
  trabant: [
    ['wheel', 3, -63, -22, 46, 0, 1],
    ['wheel', 3, 66, -22, 46, 0, 3],
    ['door', 4, -1, -63, 95, 1, 2],
  ],
  challenger: [
    ['nozzle', 4, 102, -100, 61, 0, 1],
    ['wing', 3, 56, -162, 102, 0, 2],
    ['nozzle', 4, 93, -77, 45, 1, 3],
  ],
  orphanage: [],
  box: [
    ['flap', 4, 95, -165, 64, 1, 2],
    ['flap', 4, -92, -144, 54, 2, 3],
  ],
  binder: [
    ['ring', 3, 96, -158, 37, 1, 2],
    ['ring', 3, 96, -64, 37, 1, 3],
  ],
  moon: [
    ['flag', 3, 59, -193, 60, 2, 2],
    ['shell', 4, -79, -119, 72, 2, 3],
  ],
  planet: [
    ['key', 3, -32, -209, 63, 2, 2],
    ['crust', 4, -66, -85, 54, 1, 3],
  ],
  cabinet: [
    ['button', 3, -44, -81, 28, 0, 1],
    ['screen', 4, 3, -139, 99, 1, 2],
    ['button', 3, 19, -75, 31, 2, 3],
  ],
};

const REBUILT: Partial<Record<DemolitionTarget, Part>> = {
  trabant: ['wheel', 3, -37, -136, 42, 0, 2],
  challenger: ['nozzle', 4, 81, -143, 42, 0, 2],
  box: ['flap', 4, 88, -71, 49, 0, 1],
  binder: ['ring', 3, 101, -111, 37, 0, 2],
  moon: ['flag', 3, -59, -187, 64, 0, 1],
  planet: ['key', 3, 61, -180, 54, 0, 1],
  cabinet: ['button', 3, 51, -211, 50, 0, 2],
};

function jaw(upper: boolean) {
  const wire = new Graphics({ label: upper ? 'upper jaw' : 'lower jaw' });
  wire.x = 16;
  for (const [width, color] of [
    [12, 0x301221],
    [8, 0xfba626],
    [3, 0xffee9b],
  ] as const)
    wire
      .beginPath()
      .arc(-16, 0, 16, 0, upper ? -Math.PI : Math.PI, upper)
      .stroke({ width, color, cap: 'round' });
  return wire;
}

class BinderRing extends Container {
  private readonly top = jaw(true);
  private readonly bottom = jaw(false);
  private readonly reduced;

  constructor(reduced: boolean) {
    super();
    this.reduced = reduced;
    const pin = new Graphics()
      .circle(16, 0, 6)
      .fill(0x301221)
      .circle(16, 0, 3.5)
      .fill(0xffee9b);
    this.addChild(this.top, this.bottom, pin);
  }

  // Both tips pivot about the same rivet. Keep the ring sprung after it lands.
  open(age: number) {
    const kick =
      this.reduced || age >= 0.6 ? 0 : Math.exp(-9 * age) * Math.cos(31 * age);
    const angle = 0.44 * (1 - kick);
    this.top.rotation = angle;
    this.bottom.rotation = -angle;
    if (this.y <= -44) return;
    // The lower half's centre rolls below the closed ring's axle as it opens.
    const pivot = Math.sin(this.rotation) * (1 - Math.cos(angle));
    const spread = Math.abs(Math.cos(this.rotation)) * Math.sin(angle);
    this.y -= Math.max(0, pivot + spread) * 16 * ((this.y + 44) / 22);
  }
}

// Measured centre to tread. The square cutouts include transparent corners.
function contactRadius(type: Hardware, size: number) {
  if (type === 'ring') return 22;
  if (type === 'flag') return 0.37 * size;
  if (type === 'wing') return 0.401 * size;
  return 0.484 * size;
}

class Fitting {
  readonly view;
  private readonly flight;
  private readonly part;

  constructor(cell: ScrapCell, part: Part, reduced: boolean) {
    const [type, index, , , size] = part;
    this.part = part;
    this.view =
      type === 'ring' ? new BinderRing(reduced) : pictureOf(cell(index), size);
    this.view.label = type;
    this.flight = new ScrapArc(this.view);
  }

  loosen(time: number, stage: number, side: Side, body: BreakingShell) {
    const [type, , x, , size, , release] = this.part;
    if (release !== stage) return;
    this.place(time, body);
    this.view.visible = true;
    const out = Math.abs(x) < 10 ? -side : Math.sign(x);
    const radius = contactRadius(type, size);
    if (type === 'wheel') {
      // Clear the bonnet before the apex and roll on the tread after landing.
      const vx = 264 * out;
      return this.flight.launch(time, vx, 476, vx / radius, radius);
    }
    const push = out === side ? 117 : 167;
    const upright = type === 'door' || type === 'wing' || type === 'flap';
    const face = upright ? 0 : Math.PI / 2;
    this.flight.launch(
      time,
      out * push,
      349,
      out * 8,
      radius,
      type === 'ring' ? undefined : face,
    );
  }

  private place(time: number, body: BreakingShell) {
    const [type, , x, y] = this.part;
    const jolt = body.jolt;
    const mx = x + body.view.x - y * body.view.rotation;
    const my = y + body.view.y + x * body.view.rotation;
    const loose = Math.sin(time * 5 + x) * 0.045;
    this.view.position.set(mx, my);
    this.view.rotation = body.view.rotation + 0.13 * jolt;
    if (type === 'wheel') this.view.rotation += 0.28 * body.bend;
    else if (type === 'key') this.view.rotation -= time * 0.8 + body.bend;
    else if (type === 'button') this.view.y -= 9 * Math.abs(jolt);
    else if (type === 'flag') this.view.rotation += loose * 2;
    else if (type === 'ring') this.view.rotation += (body.bend - 1) * 1.7;
    else this.view.rotation += loose + 0.2 * body.bend * jolt;
  }

  private land(time: number) {
    this.flight.pose(time);
    if (this.view instanceof BinderRing)
      return this.view.open(time - this.flight.at);
    const size = this.part[4];
    const angle = this.view.rotation;
    const extent = Math.abs(Math.sin(angle)) + Math.abs(Math.cos(angle));
    // Keep even a tumbling corner inside the lip of the apron.
    this.view.y = Math.min(this.view.y, 11 - size * extent * 0.5);
  }

  pose(time: number, body: BreakingShell) {
    if (this.flight.at >= 0) return this.land(time);
    this.view.visible = body.bend >= this.part[5];
    if (this.view.visible) this.place(time, body);
  }
}

function danglingHub() {
  const rim = new Graphics({ label: 'exposed axle' })
    .circle(0, 0, 20)
    .fill(0x261921)
    .stroke({ width: 3, color: 0x17101b })
    .circle(0, 0, 15)
    .fill(0x5a4839)
    .stroke({ width: 2, color: 0x98806c })
    .circle(0, 0, 10)
    .fill(0x27191d)
    .poly([-5, -3, 2, -6, 6, 0, 1, 6, -5, 4])
    .fill(0xc4884e);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    rim.circle(12 * Math.cos(a), 12 * Math.sin(a), 1.8).fill(0xf1ce91);
  }
  return rim;
}

class Axles {
  private readonly front = danglingHub();
  private readonly rear = danglingHub();

  constructor(layer: Container) {
    layer.addChild(this.front, this.rear);
  }

  pose(time: number, body: BreakingShell) {
    const bend = body.bend;
    this.front.visible = bend >= 1 && bend < 4;
    this.rear.visible = bend >= 3 && bend < 4;
    this.front.position.set(-63 + 2.5 * bend, -22 + body.jolt * 2);
    this.front.rotation = time * 2 + body.jolt;
    this.rear.position.set(66 - 2.5 * bend, -19);
    this.rear.rotation = -time * 3 - body.jolt;
    this.rear.scale.y = 0.75;
  }
}

class Dynamo {
  private readonly view = new Container({ label: 'treadmill' });
  private readonly rim = new Graphics({ label: 'live wheel' });
  private readonly hamster;

  constructor(layer: Container, cell: ScrapCell) {
    this.hamster = scrapJoint(this.view, cell(1), 'generator', 110, 99, 69, 82);
    this.hamster.anchor.set(0.5);
    this.hamster.scale.set(240 / 288);
    this.view.position.set(-1, -119);
    this.rim.ellipse(0, 0, 40, 40).stroke({ width: 2, color: 0xeaa430 });
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      const x = Math.cos(a);
      const y = Math.sin(a);
      this.rim
        .moveTo(x * 37, y * 37)
        .lineTo(x * 43, y * 43)
        .stroke({ width: 3, color: 0xffdf6a, cap: 'round' });
    }
    this.view.addChild(this.rim);
    layer.addChild(this.view);
  }

  pose(time: number, body: BreakingShell) {
    this.view.visible = body.bend >= 2 && body.bend < 4;
    const run = Math.sin(29 * time);
    this.hamster.rotation = run * 0.043;
    this.hamster.y = 1 - Math.abs(run) * 3;
    this.rim.rotation = -3.9 * time - body.bend * 0.4;
  }
}

/** Real fittings release at different failures, never from the middle of the air. */
export class LooseFittings {
  readonly view = new Container({ label: 'hardware' });
  private readonly parts;
  private readonly mechanism;

  constructor(
    target: DemolitionTarget,
    cell: ScrapCell,
    lap: number,
    body: BreakingShell,
    reduced: boolean,
  ) {
    this.mechanism =
      target === 'planet'
        ? new Dynamo(body.view, cell)
        : target === 'trabant'
          ? new Axles(body.view)
          : null;
    this.parts = FITTINGS[target].map(
      (part) => new Fitting(cell, part, reduced),
    );
    const extra = REBUILT[target];
    if (extra && lap > 0) this.parts.push(new Fitting(cell, extra, reduced));
    for (const part of this.parts) this.view.addChild(part.view);
  }

  release(step: number, time: number, side: Side, body: BreakingShell) {
    for (const part of this.parts) part.loosen(time, step, side, body);
  }

  pose(time: number, body: BreakingShell) {
    this.mechanism?.pose(time, body);
    for (const part of this.parts) part.pose(time, body);
  }
}
