import assert from 'node:assert/strict';
import test from 'node:test';
import { Format, NtExecutable, NtExecutableResource, Resource } from 'resedit';
import { digest } from '../../portable/identity.mjs';
import { windowsLauncher } from '../windows.mjs';
import { windowsFixture } from './windows-fixture.mjs';

const labels = {
  CompanyName: 'Unit Test',
  LegalCopyright: '© Fixture only',
  ProductName: 'Hoof and Yeet',
  FileDescription: 'Hoof and Yeet',
  InternalName: 'HoofAndYeet',
  OriginalFilename: 'HoofAndYeet.exe',
};

function brand({ launcher, ico }, version = '1.12.2.86') {
  return windowsLauncher(launcher, ico, {
    ...labels,
    iconSha256: digest(ico),
    version,
  });
}

function inspect(bytes) {
  const image = NtExecutable.from(bytes);
  const { entries } = NtExecutableResource.from(image);
  const [version] = Resource.VersionInfo.fromEntries(entries);
  const { optionalHeader: header, optionalHeaderDataDirectory: directory } =
    image.newHeader;
  const [resource, reloc] = image.getAllSections();
  assert.equal(
    header.sizeOfInitializedData,
    resource.info.sizeOfRawData + reloc.info.sizeOfRawData,
  );
  assert.equal(
    header.sizeOfImage,
    Math.ceil(
      (reloc.info.virtualAddress + reloc.info.virtualSize) /
        header.sectionAlignment,
    ) * header.sectionAlignment,
  );
  assert.equal(directory.get(5).virtualAddress, reloc.info.virtualAddress);
  assert.equal(directory.get(2).size, resource.info.virtualSize);
  assert.deepEqual(directory.get(4), { virtualAddress: 0, size: 0 });
  assert.equal(image.getExtraData(), null);
  const untouched = entries.filter((e) => e.type === 10 || e.type === 24);
  return { entries, version, untouched, reloc };
}

void test('The pre-sign candidate updates both fixed and localized versions and preserves the parent and launcher metadata', async () => {
  const stock = await windowsFixture();
  const original = digest(stock.launcher);
  const child = brand(stock);
  assert.equal(digest(stock.launcher), original);
  assert.notEqual(digest(child), original);
  assert.ok(
    child.equals(brand(stock)),
    'The same inputs must reproduce the handoff',
  );
  const before = inspect(stock.launcher);
  const { version, untouched, reloc } = inspect(child);
  assert.ok(reloc.info.pointerToRawData > before.reloc.info.pointerToRawData);
  assert.ok(reloc.info.virtualAddress > before.reloc.info.virtualAddress);
  assert.deepEqual(reloc.data, before.reloc.data);
  assert.deepEqual(untouched, before.untouched);
  const lang = { lang: 1033, codepage: 1200 };
  assert.deepEqual(version.getAvailableLanguages(), [lang]);
  assert.deepEqual(version.getStringValues(lang), {
    ...labels,
    FileVersion: '1.12.2.86',
    ProductVersion: '1.12.2.86',
    SquirrelAwareVersion: '1',
  });
  assert.deepEqual(version.fixedInfo, {
    ...before.version.fixedInfo,
    fileVersionMS: 0x1000c,
    fileVersionLS: 0x20056,
    productVersionMS: 0x1000c,
    productVersionLS: 0x20056,
  });
  assert.equal(
    inspect(brand(stock, '65535.65535.65535.65535')).version.fixedInfo
      .fileVersionLS,
    0xffffffff,
  );
  assert.throws(
    () => brand({ ...stock, launcher: child }),
    /stock Electron launcher/,
  );
});

void test('All eight icon group descriptors and native image IDs point at the exact corresponding launcher PNGs', async () => {
  const stock = await windowsFixture();
  const { entries } = inspect(brand(stock));
  const raw = Buffer.from(entries.find((e) => e.type === 14).bin);
  const icons = entries.filter((e) => e.type === 3);
  assert.equal(icons.length, 8);
  assert.equal(raw.length, 6 + 14 * 8);
  assert.equal(raw.subarray(0, 6).toString('hex'), '000001000800');
  const sizes = [16, 20, 24, 32, 40, 48, 64, 256];
  for (const [i, size] of sizes.entries()) {
    const from = 6 + 16 * i,
      to = 6 + 14 * i;
    assert.equal(raw[to] || 256, size);
    assert.ok(
      raw.subarray(to, to + 12).equals(stock.ico.subarray(from, from + 12)),
    );
    const id = raw.readUInt16LE(to + 12);
    const part = icons.find((e) => e.id === id && e.lang === 1033);
    const start = stock.ico.readUInt32LE(from + 12);
    const end = start + stock.ico.readUInt32LE(from + 8);
    assert.ok(
      Buffer.from(part.bin).equals(stock.ico.subarray(start, end)),
      'Wrong image at ' + size,
    );
  }
});

void test('A stale launcher, malformed ICO, changed architecture or overlay never produces a handoff', async () => {
  const stock = await windowsFixture();
  assert.throws(
    () =>
      windowsLauncher(stock.launcher, stock.ico, {
        iconSha256: digest('wrong'),
      }),
    /icon changed/,
  );
  assert.throws(
    () => brand({ ...stock, ico: Buffer.from('fixture launcher') }),
    /eight launcher icons/,
  );
  assert.throws(
    () => brand({ ...stock, launcher: Buffer.from('miniature stock binary') }),
    /binary format|bounds|DataView/i,
  );
  const image = NtExecutable.from(stock.launcher);
  image.newHeader.fileHeader.machine = 0xaa64;
  assert.throws(
    () => brand({ ...stock, launcher: Buffer.from(image.generate()) }),
    /x64 launcher/,
  );
  image.newHeader.fileHeader.machine = 0x8664;
  image.setExtraData(Uint8Array.of(1, 2, 3));
  assert.throws(
    () => brand({ ...stock, launcher: Buffer.from(image.generate()) }),
    /overlay/,
  );
});

void test('Even an empty certificate table with a dangling location blocks editing the unsigned fixture', async () => {
  const stock = await windowsFixture();
  const bytes = stock.launcher.buffer;
  const dos = Format.getImageDosHeader(bytes);
  const header = Format.getImageNtHeadersByDosHeader(bytes, dos);
  const cert = Format.ImageDirectoryEntry.Certificate;
  header.optionalHeaderDataDirectory.set(cert, {
    virtualAddress: 4096,
    size: 0,
  });
  assert.throws(() => brand(stock), /certificate directory/);
  header.optionalHeaderDataDirectory.set(cert, {
    virtualAddress: 4096,
    size: 8,
  });
  assert.throws(() => brand(stock), /signed executable/);
});

void test('A foreign version table, an unexpected group or an orphan icon stops the release', async () => {
  const stock = await windowsFixture();
  const reject = (edit, pattern) => {
    const exe = NtExecutable.from(stock.launcher);
    const res = NtExecutableResource.from(exe);
    edit(res);
    res.outputResource(exe);
    assert.throws(
      () => brand({ ...stock, launcher: Buffer.from(exe.generate()) }),
      pattern,
    );
  };
  reject(({ entries }) => {
    entries.find((e) => e.type === 16).lang = 1031;
  }, /version resource/);
  reject(({ entries }) => {
    entries.find((e) => e.type === 14).id = 2;
  }, /icon group/);
  reject(({ entries }) => {
    entries.find((e) => e.type === 3).id = 99;
  }, /Missing launcher icon/);
});
