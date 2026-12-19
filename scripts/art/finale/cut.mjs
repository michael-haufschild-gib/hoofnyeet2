import { crop } from '../midway/studio.mjs';

/** Trace in a cutout's local pixel coordinates, independently of the page's sampling scale. */
export function cut(file, rect, path) {
  return crop(
    file,
    rect,
    '<path fill-rule="evenodd" transform="translate(' +
      rect[0] +
      ' ' +
      rect[1] +
      ')" d="' +
      path +
      '"/>',
  );
}

/** A split face needs the same colour treatment as its unsplit neighboring parts. */
export async function feature(press, name, cast, rect, path) {
  const part = await cut('public/arcade/cast/' + cast + '.webp', rect, path);
  await press.put(
    name,
    part
      .modulate({ saturation: 0.75 })
      .linear([0.85, 0.84, 0.79, 1], [17, 17, 18, 0]),
  );
}
