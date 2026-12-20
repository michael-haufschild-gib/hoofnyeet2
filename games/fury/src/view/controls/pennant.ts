import { Container, Graphics } from 'pixi.js';
const INK = 0x210e21;
/** A folded race flag. The sprinter gets an inked alarm even without colour. */
function pennant(urgent: boolean) {
  const flag = new Graphics()
    .poly([-15, -13, -4, -12, 16, 0, -3, 12, -15, 13, -12, 0])
    .fill(urgent ? 0xff6247 : 0xffdf57)
    .stroke({ color: INK, width: 3.5, join: 'round' })
    .poly([-12, -10, -4, -9, 7, -2, -4, -6, -11, -6])
    .fill(0xfff7cd)
    .poly([-11, 6, -3, 6, 10, 1, -4, 10, -12, 10])
    .fill(urgent ? 0xd82042 : 0xff902e);
  if (urgent)
    flag.poly([-7, -8, -1, -8, -2, 2, -6, 2]).circle(-4, 6, 2.5).fill(INK);
  return flag;
}

/** Both warnings stay resident so a fast lane change never rebuilds the flag. */
export function roadside(layer: Container) {
  const view = layer.addChild(new Container({ visible: false }));
  const ordinary = view.addChild(pennant(false));
  const urgent = view.addChild(pennant(true));
  return { view, ordinary, urgent };
}
