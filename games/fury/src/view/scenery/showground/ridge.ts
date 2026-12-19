import { Container, Matrix, Point } from 'pixi.js';

/** Local pins on the near ridge and their flight over the fighting lane share a camera transform. */
export abstract class RidgeFrame {
  readonly view = new Container({ label: 'showground' });
  readonly flight = new Container({ label: 'to the headliner' });
  private readonly destination = new Matrix();
  private readonly source = new Matrix();
  private readonly anchor = new Point();
  private readonly projected = new Point();
  left = 0;
  right = 0;
  floor = 0;
  roof = 0;
  front = 1;
  crowd: {
    knock(x: number, dir: number): void;
    cheer(x: number): void;
  } | null = null;

  /** Convert a moving attachment's pin to the ridge without using last frame's camera. @hot */
  locate(point: Point, part: Container, x: number, y: number) {
    point.set(x, y);
    this.view.toLocal(point, part, point);
  }

  /** Each machine has one release. Save the last contact in arena units through a phone rotation. @hot */
  release(pin: Point) {
    this.destination.apply(pin, this.anchor);
  }

  get contact() {
    return this.destination.applyInverse(this.anchor, this.projected);
  }

  /** Keep the same axes on both sides of the crowd even while the camera kicks. @hot */
  protected align(world: Container, ridge: Container | null) {
    const source = this.view.getGlobalTransform(this.source);
    const inverse = world.getGlobalTransform(this.destination).invert();
    const transform = inverse.append(source);
    this.flight.setFromMatrix(transform);
    if (ridge?.parent === world) ridge.setFromMatrix(transform);
    this.front = world.scale.y / this.view.scale.y;
  }
}
