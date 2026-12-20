import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import type { Headliner } from '../../headliners/headliner';
import type { Show } from '../../show';
import { stuntProp } from '../../gear/acts';
import { RunningLink } from '../../scenery/showground/link';
import { Debris } from '../debris';
import { LastRevolution } from './engine';
import { race, CATCH, RACE_TIME } from './race';

const PRESS = 0.43;
const HALF_LINK = 62;
const DROP = 0.11;

function steam(mill: Container, art: FuryArt) {
  const spray = new Debris(mill);
  for (let i = 0; i < 9; i++) {
    const wool = i % 3 === 1;
    spray.toss(
      wool ? art.cutout('paddock', 0) : art.common('carnage/droplet'),
      wool ? 'regurgitated fleece' : 'ketchup',
      0.12 + i * 0.059,
      0.39,
      wool ? 27 : 18,
      -47 - 24 * (i % 5),
      -79 - (i % 4) * 35,
      113,
      i - 6,
    );
  }
  return spray;
}

/** Both victims bulge out through the same casing. Only that link survives the break-up. */
class SecondHelping extends Container {
  private readonly link;
  private readonly head;
  private readonly tail;
  private readonly nip = new Point();
  private readonly from = new Point();
  private pitch = 0;

  constructor(art: FuryArt, side: Side, body: Container) {
    super({ label: 'seconds out', zIndex: 0.5 });
    this.link = new RunningLink(art);
    const { view, casing, hoof } = this.link;
    this.addChild(body, view);
    view.scale.x = -side;
    for (const foot of hoof) foot.visible = false;
    this.head = stuntProp(art, 'paddock', casing, 3, 46, 'escapee');
    this.tail = stuntProp(art, 'paddock', casing, 1, 37, 'accomplice');
  }

  /** Anchor the rear knot between both sets of teeth even during a sideways recoil. @hot */
  squeeze(mill: Container, k: number) {
    const { view, casing } = this.link;
    const extend = ease.smoothstep((k - 0.08) / 0.92);
    const force = Math.sin(k * Math.PI);
    this.nip.set(-71, 5);
    view.toLocal(this.nip, mill, this.nip);
    this.pitch = 0.34 * extend + 0.08 * Math.sin(14 * k) * force;
    const end = HALF_LINK * extend;
    this.from.set(
      this.nip.x + Math.cos(this.pitch) * end,
      this.nip.y + Math.sin(this.pitch) * end,
    );
    casing.position.copyFrom(this.from);
    casing.rotation = this.pitch;
    casing.scale.set(extend, ease.outQuad(extend) * (1 + 0.2 * force));
    this.faces(
      ease.outBack((k - 0.23) / 0.35),
      ease.outBack((k - 0.58) / 0.42),
      force,
    );
  }

  private faces(first: number, second: number, nod: number) {
    this.head.scale.set(0.32 * first);
    this.head.position.set(60 - nod * 5, -9 + nod * 5);
    this.head.rotation = 0.19 * nod;
    this.tail.scale.set(-0.27 * second, 0.27 * second);
    this.tail.position.set(-41 - nod * 3, -13 - nod * 6);
    this.tail.rotation = -0.33 * nod - 0.18;
  }

  /** Four empty legs catch the link, buckle under its weight and vault the bench. @hot */
  flee(age: number, stage: Show['stage']) {
    // The nose falls past the pony's somersault before the far knot swings in.
    const fall = ease.smoothstep((age - DROP) / (CATCH - DROP));
    const pendulum = Math.sin(Math.PI * ease.smoothstep(age / 0.2));
    const { casing } = this.link;
    race(this.link, age, stage.layout.span);
    casing.x += (1 - fall) * this.from.x;
    casing.y += (1 - ease.outQuad(age / CATCH)) * (this.from.y - casing.y);
    casing.rotation += (1 - fall) * this.pitch + 1.36 * pendulum;
    this.faces(1, 1, Math.sin(21 * age));
    // Vault upstage of the victory rear without ever crossing the pony's face.
    if (casing.x > 55 && this.parent !== stage.decor)
      stage.decor.addChild(this);
  }

  override destroy() {
    super.destroy({ children: true });
  }
}

function footsteps(show: Show, prior: number, age: number) {
  if (prior < CATCH && age >= CATCH) show.cues.play('catch-link');
  if (prior < 0.66 && age >= 0.66) show.cues.play('leg-it');
}

function recoil(
  body: Container,
  from: Point,
  side: Side,
  p: number,
  span: number,
  engine: LastRevolution | null,
) {
  const kick = ease.outCubic(p);
  const room = 1 - ease.smoothstep((span - 300) / 90);
  const rise = (24 + 100 * room) * kick;
  // Keep the face outside the ascending shoe even after a point-blank hoof.
  const push = engine ? 238 - 40 * room - side * from.x : 44;
  const brace = engine ? (42 + 4 * room) * ease.outCubic(p / 0.22) : 0;
  body.position.set(from.x + side * push * kick, from.y - rise + brace);
}

/** The final recoil releases the old rollers and their supper on one clock. */
export function regurgitate(
  show: Show,
  actor: Headliner,
  mill: Container,
  side: Side,
  time: number,
  scatter: () => void,
  deadline?: number,
) {
  const body = actor.view;
  const from = new Point(body.x, body.y);
  const serving = new SecondHelping(show.art, side, body);
  const spray = steam(mill, show.art);
  const burst = () => {
    if (body.destroyed) return;
    scatter();
    actor.dispose();
  };
  const press = deadline ?? PRESS;
  const engine =
    deadline === undefined ? null : new LastRevolution(body, mill, show.art);
  const span = press + RACE_TIME;
  let prior = 0;
  // The winning rev starts on the hoof, before a returned egg reaches the mill.
  if (!engine) show.cues.play('unminced');
  show.extras.play(
    span,
    serving,
    (k) => {
      const age = span * k;
      footsteps(show, prior - press, age - press);
      prior = age;
      if (!body.destroyed) {
        const p = Math.min(1, age / press);
        recoil(body, from, side, p, show.stage.layout.span, engine);
        actor.finish(time + p * PRESS, p * PRESS);
        serving.squeeze(mill, p);
        spray.update(p, -71, 5);
        engine?.pose(p, mill, body, side);
      }
      if (age < press) return;
      burst();
      serving.flee(age - press, show.stage);
    },
    burst,
  );
}
