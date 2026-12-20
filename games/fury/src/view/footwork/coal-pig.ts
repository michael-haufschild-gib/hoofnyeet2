import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { ventImpulse } from '../scenery/vents/marks';
import { CoalBody } from './coal-fracture';

class Angel {
  readonly view = new Container({ label: 'flying spare rib' });
  readonly plumage = new Container();
  private readonly wings;
  private readonly halo;
  private readonly face;

  constructor(art: FuryArt) {
    this.wings = [-1, 1].map((side) => {
      const wing = stuntProp(
        art,
        'rotisserie',
        this.plumage,
        10,
        101,
        'rib wing',
      );
      wing.anchor.set(0.17, 0.72);
      wing.scale.x *= side;
      wing.position.set(42 * side, -6);
      return wing;
    });
    stuntProp(art, 'rotisserie', this.view, 8, 124, 'spare rib');
    this.face = stuntProp(art, 'rotisserie', this.view, 9, 87, 'scream');
    this.halo = stuntProp(art, 'rotisserie', this.view, 11, 99, 'halo');
  }

  /** First the shorts try to fly. Only the rib can carry the wings away. @hot */
  fly(age: number, shorts: Sprite) {
    const u = age - 0.89;
    this.view.visible = u >= 0;
    this.plumage.visible = age > 0.058;
    const flap = Math.sin(20 * u);
    const lift = ease.outCubic(u / 0.255);
    // A wide stage needs the same acceleration even after portrait would clear.
    const leave = Math.max(0, (u - 0.205) / 0.28);
    this.view.position.set(
      shorts.x * (1 - lift) -
        17 * lift * Math.sin(6 * u) -
        560 * leave * leave * leave,
      shorts.y * (1 - lift) + (27 - 5 * flap) * lift,
    );
    this.view.rotation = shorts.rotation * (1 - lift) + 0.09 * flap * lift;
    this.view.alpha = 1 - ease.smoothstep((u - 0.61) / 0.24);
    this.plumage.position.copyFrom(this.view.position);
    this.plumage.rotation = this.view.rotation;
    this.plumage.alpha = this.view.alpha;
    this.plumage.scale.set(
      (1.19 - 0.19 * lift) * ease.outBack((age - 0.058) / 0.15),
    );
    for (const wing of this.wings)
      wing.rotation = Math.sign(wing.scale.x) * (0.36 + 0.68 * flap);
    if (!this.view.visible) return;
    this.view.scale.set(0.16 + 0.84 * ease.outBack(u / 0.23));
    this.face.position.set(-30, -14 - 6 * flap);
    this.face.rotation = -0.12 + 0.13 * flap;
    this.halo.position.set(
      4,
      -89 + 44 * (1 - ease.outBack((u - 0.08) / 0.32)) - 4 * flap,
    );
    this.halo.rotation = 0.15 - 0.21 * flap;
  }
}

class Cook {
  readonly view = new Container({ label: 'barbecue chef' });
  private readonly head;
  private readonly legs;
  private readonly hook;
  private readonly pepper;
  private readonly pin;
  private readonly tongue;
  private readonly nose;
  private readonly tail;

  constructor(art: FuryArt) {
    const prop = (cell: number, size: number, name: string) =>
      stuntProp(art, 'rotisserie', this.view, cell, size, name);
    this.tail = prop(7, 66, 'tail');
    this.tail.anchor.set(0.23, 0.87);
    this.tail.position.set(63, -9);
    this.legs = [0, 1, 2].map((i) => {
      const leg = prop(2, 89, 'trotter');
      leg.anchor.set(0.5, 0.16);
      leg.position.set(70 - i * 37, 24);
      return leg;
    });
    this.hook = prop(2, 89, 'ring hoof');
    this.hook.anchor.set(0.5, 0.16);
    this.hook.position.set(-50, 29);
    prop(0, 167, 'belly').x = 23;
    this.head = prop(1, 157, 'glutton');
    this.head.anchor.set(0.73, 0.58);
    this.tongue = prop(7, 79, 'tongue');
    this.tongue.anchor.set(0.87, 0.24);
    this.pin = prop(11, 48, 'safety ring');
    this.pepper = stuntProp(art, 'napalm', this.view, 8, 98, 'chilli grenade');
    this.nose = stuntProp(art, 'bunker', this.view, 11, 47, 'smoke ring');
  }

  /** A hoof snags the ring. The chilli flips into an open mouth on the rebound. @hot */
  private swallow(p: number) {
    const pull = ease.smoothstep((p - 0.2) / 0.106);
    const toss = ease.smoothstep((p - 0.3) / 0.16);
    const bite = ease.smoothstep((p - 0.44) / 0.039);
    const hook = 4 * toss * (1 - toss);
    const x = -133 + 43 * toss;
    const y = 62 - 55 * toss - 111 * hook;
    this.pepper.visible = bite < 1;
    this.pepper.position.set(x, y);
    this.pepper.rotation = 0.47 + 0.15 * pull + 5.6 * toss;
    this.pepper.height = 94 * (1 - bite);
    this.pepper.width = 94 * (1 - bite);
    this.pin.visible = p < 0.47;
    this.pin.position.set(
      -149 - 52 * pull,
      32 - 83 * pull + 425 * ease.inQuad((p - 0.31) / 0.35),
    );
    this.pin.rotation = -0.43 + 1.4 * pull + 34 * Math.max(0, p - 0.306);
    const reach =
      ease.smoothstep((p - 0.095) / 0.095) *
      (1 - ease.smoothstep((p - 0.306) / 0.055));
    const dx = -4 + (this.pin.x - this.hook.x + 4) * reach;
    const dy = 57 + (this.pin.y - this.hook.y - 57) * reach;
    this.hook.rotation = -Math.atan2(dx, dy);
    this.hook.scale.y = Math.hypot(dx, dy) / 100;
    this.pin.alpha = 1 - ease.smoothstep((p - 0.41) / 0.06);
    this.tongue.position.set(-88, 12);
    this.tongue.rotation = 0.35 - 0.8 * hook;
    this.tongue.width = 45 + 52 * hook;
    this.tongue.visible = p > 0.23 && p < 0.465;
  }

  /** The harmless first burp gives the cook just enough time to look pleased. @hot */
  pose(p: number) {
    const gulp = ventImpulse(p, 0.41, 0.49, 0.572);
    const wind = ventImpulse(p, 0.53, 0.66, 0.73);
    const recoil = ventImpulse(p, 0.661, 0.738, 1);
    const motor = Math.sin(p * 34);
    const trot = 1 - ease.smoothstep((p - 0.19) / 0.2);
    this.head.position.set(
      -33 + 17 * gulp + 9 * wind - 9 * recoil,
      -16 + 17 * gulp - 12 * wind + 4 * motor,
    );
    this.head.rotation =
      0.07 * motor + 0.51 * gulp - 0.27 * wind + 0.25 * recoil;
    this.tail.rotation = 0.23 * motor + 0.46 * wind;
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i];
      if (leg)
        leg.rotation =
          (i % 2 ? 1 : -1) * (0.34 + 0.74 * trot * motor + 0.71 * recoil) +
          0.34 * gulp;
    }
    const ring = ease.linear((p - 0.51) / 0.14);
    this.nose.visible = ring > 0 && ring < 1;
    this.nose.position.set(-119 - 65 * ring, -24 - 43 * ring);
    this.nose.rotation = 1.26;
    this.nose.setSize(23 + 55 * ring);
    this.nose.alpha = 1 - ease.inQuad(ring);
    this.swallow(p);
  }
}

/** A grenade tasting goes badly. Its only survivor is a single sainted rack of ribs. */
export class BarbecueBoar {
  readonly view = new Container({ label: 'pitmaster' });
  private readonly cook;
  private readonly lump;
  private readonly face;
  private readonly thumb;
  private readonly shorts;
  private readonly angel;

  constructor(art: FuryArt) {
    this.cook = new Cook(art);
    this.lump = new CoalBody(art, 0, 'cook');
    this.angel = new Angel(art);
    this.view.addChild(this.cook.view, this.lump, this.angel.plumage);
    this.thumb = stuntProp(art, 'bunker', this.view, 8, 90, 'still good');
    this.face = stuntProp(art, 'bunker', this.view, 7, 132, 'surprised coal');
    this.shorts = stuntProp(art, 'bunker', this.view, 9, 110, 'insurance');
    this.view.addChild(this.angel.view);
  }

  /** Long comic hold before the thumbs-up takes the rest of him apart. @hot */
  private smoulder(age: number) {
    const fall = ease.linear((age - 0.79) / 0.36);
    const brace = ventImpulse(age, 0.27, 0.55, 0.91);
    this.lump.perform(7, 4, 189, age, 246);
    const { x, y } = this.lump.position;
    this.face.position.set(
      x - 57 - 47 * fall,
      y - 4 + 12 * brace + 166 * fall * fall,
    );
    this.face.rotation = -0.1 + 0.21 * brace - 3.6 * fall;
    this.face.alpha = 1 - ease.smoothstep((fall - 0.25) / 0.56);
    this.thumb.position.set(
      x + 88 + 44 * fall,
      y + 24 - 59 * brace + 149 * fall * fall,
    );
    this.thumb.rotation = 0.53 - 0.87 * brace + 5.3 * fall;
    this.thumb.alpha = this.face.alpha;
    this.shorts.position.set(x + 37, y + 48 + 163 * fall * fall);
    this.shorts.rotation = -0.3 + 2.7 * fall;
    this.shorts.alpha = 1 - ease.smoothstep((fall - 0.56) / 0.41);
  }

  /** Mirroring the entrance keeps the mouth, pepper and rocket exhaust on the same axis. @hot */
  pose(p: number, age: number) {
    const arrive = ease.outCubic(p / 0.185);
    const spit = ventImpulse(p, 0.63, 0.702, 0.9);
    this.cook.view.visible = age < 0;
    this.lump.visible =
      this.face.visible =
      this.thumb.visible =
      this.shorts.visible =
        age >= 0;
    if (age >= 0) {
      this.smoulder(age);
      return this.angel.fly(age, this.shorts);
    }
    this.angel.view.visible = this.angel.plumage.visible = false;
    this.cook.view.position.set(
      57 * (1 - arrive) + 14 * spit,
      -138 * (1 - arrive) + 7 * Math.sin(13 * p),
    );
    this.cook.view.rotation =
      -0.43 * (1 - arrive) + 0.13 * Math.sin(10 * p) + 0.29 * spit;
    this.cook.view.scale.set(0.32 + 0.68 * arrive);
    this.cook.view.alpha = arrive;
    this.cook.pose(p);
  }
}
