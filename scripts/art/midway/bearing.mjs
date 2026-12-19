import sharp from 'sharp';

function tint(src, row, i, j, u, v, c) {
  const a = (i + j * row) * 3 + c;
  const b = a + row * 3;
  return Math.round(
    (1 - v) * (src[a] + (src[a + 3] - src[a]) * u) +
      v * (src[b] + (src[b + 3] - src[b]) * u),
  );
}

function shade(pixels, k, src, row, x, y) {
  const l = Math.floor(x);
  const t = Math.floor(y);
  for (let c = 0; c < 3; c++) {
    pixels[k + c] = tint(src, row, l, t, x - l, y - t, c);
  }
}

/** Reconstruct a face-on wheel, optionally borrowing symmetry for the sector hidden by a pipe. */
export async function frontWheel(file, size, plane, remap) {
  const { data: src, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const [x, y, a, b, c, d] = plane;
  const pixels = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const dx = (2 * i + 1) / size - 1;
      const dy = (2 * j + 1) / size - 1;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r > 1) continue;
      const source = remap(dx, dy, r);
      if (!source) continue;
      const [u, v] = source;
      const px = x + u * a + v * c - 0.5;
      const py = y + u * b + v * d - 0.5;
      const k = (j * size + i) * 4;
      shade(pixels, k, src, info.width, px, py);
      pixels[k + 3] = Math.round(Math.min(1, (1 - r) * size * 0.5) * 255);
    }
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 4 } });
}
