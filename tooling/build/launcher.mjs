import assert from 'node:assert/strict';
import sharp from 'sharp';

/** The same approved 1024 px painting supplies the installed game on every platform. */
export const LAUNCHER_ART = 'assets/source-art/arcade/launcher.png';

// Small and large icons at 100%, 125%, 150% and 200%, plus Explorer's full preview.
const WINDOWS = [16, 20, 24, 32, 40, 48, 64, 256];

function windowsIcon(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (const [i, image] of images.entries()) {
    const entry = 6 + 16 * i;
    // ICO reserves a zero width or height for 256 pixels. Planes and depth describe RGBA.
    const size = WINDOWS[i] === 256 ? 0 : WINDOWS[i];
    header[entry] = size;
    header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  }
  return Buffer.concat([header, ...images]);
}

/** Bake native launcher files once at build time, outside the renderer's address space. */
export async function desktopLauncherFiles(bytes) {
  const source = sharp(bytes);
  const { format, width, height, hasAlpha } = await source.metadata();
  assert.deepEqual(
    [format, width, height, hasAlpha],
    ['png', 1024, 1024, false],
  );
  const sizes = await Promise.all(
    WINDOWS.map((side) =>
      source.clone().resize(side).ensureAlpha().png().toBuffer(),
    ),
  );
  const dock = await source.resize(512).png().toBuffer();
  return new Map([
    ['app/buttercup.png', dock],
    ['app/buttercup.ico', windowsIcon(sizes)],
  ]);
}
