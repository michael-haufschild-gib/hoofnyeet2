import assert from 'node:assert/strict';
import {
  Data,
  Format,
  NtExecutable,
  NtExecutableResource,
  Resource,
} from 'resedit';
import { digest } from '../portable/identity.mjs';

const language = { lang: 1033, codepage: 1200 };
const types = Format.ImageDirectoryEntry;
const ascending = [16, 20, 24, 32, 40, 48, 64, 256];

function artwork(ico) {
  const file = Data.IconFile.from(ico);
  assert.equal(
    file.icons.length,
    ascending.length,
    'Expected eight launcher icons',
  );
  assert.ok(
    Buffer.from(file.generate()).equals(ico),
    'Invalid launcher directory',
  );
  return file.icons.map(({ data, planes, bitCount }, i) => {
    assert.ok(
      data.isRaw() && planes === 1 && bitCount === 32,
      'Expected RGBA launcher icons',
    );
    const image = Buffer.from(data.bin);
    const size = ascending[i];
    assert.equal(
      image.subarray(0, 8).toString('hex'),
      '89504e470d0a1a0a',
      'Expected a PNG',
    );
    assert.deepEqual(
      [
        data.width,
        data.height,
        image.readUInt32BE(16),
        image.readUInt32BE(20),
        image[24],
        image[25],
      ],
      [size, size, size, size, 8, 6],
      'Incorrect launcher size or depth',
    );
    return data;
  });
}

function initialized(exe) {
  return exe
    .getAllSections()
    .reduce(
      (total, { info }) =>
        total + (info.characteristics & 0x40 ? info.sizeOfRawData : 0),
      0,
    );
}

// Electron's resource table can expand into the terminal relocation section.
// No executable section may be moved, and signed or overlaid input is ineligible.
function layout(exe) {
  const {
    fileHeader,
    optionalHeader: h,
    optionalHeaderDataDirectory: dirs,
  } = exe.newHeader;
  assert.ok(
    fileHeader.machine === 0x8664 &&
      !exe.is32bit() &&
      !(fileHeader.characteristics & 0x2000),
    'Expected an x64 launcher',
  );
  assert.deepEqual(
    dirs.get(types.Certificate),
    { virtualAddress: 0, size: 0 },
    'Refusing certificate directory',
  );
  assert.ok(!exe.getExtraData(), 'Unexpected launcher overlay');
  const [resource, reloc] = exe
    .getAllSections()
    .slice(-2)
    .map((s) => s.info);
  assert.deepEqual(
    [resource?.name, reloc?.name],
    ['.rsrc', '.reloc'],
    'Unexpected launcher layout',
  );
  assert.equal(resource.characteristics, 0x40000040);
  assert.equal(reloc.characteristics, 0x42000040);
  for (const [type, s] of [
    [types.Resource, resource],
    [types.BaseRelocation, reloc],
  ])
    assert.deepEqual(dirs.get(type), {
      virtualAddress: s.virtualAddress,
      size: s.virtualSize,
    });
  const end = (s) =>
    Math.ceil((s.virtualAddress + s.virtualSize) / h.sectionAlignment) *
    h.sectionAlignment;
  assert.equal(reloc.virtualAddress, end(resource));
  assert.equal(
    reloc.pointerToRawData,
    resource.pointerToRawData + resource.sizeOfRawData,
  );
  assert.equal(h.sizeOfImage, end(reloc));
  assert.equal(
    h.sizeOfInitializedData,
    initialized(exe),
    'Mismatched initialized data size',
  );
  return { resource: resource.pointerToRawData, reloc: reloc.pointerToRawData };
}

// Compare every byte outside the resource section except the eight PE32+ layout
// words checked above. This includes imports, code, page permissions and padding.
function unchanged(input, output, exe, source, child) {
  const nt = exe.dosHeader.newHeaderAddress;
  const directory = nt + exe.newHeader.getDataDirectoryOffset();
  const section =
    nt +
    exe.newHeader.getSectionHeaderOffset() +
    (exe.getAllSections().length - 2) * Format.ImageSectionHeaderArray.itemSize;
  const skip = [
    nt + 32,
    nt + 80,
    directory + 20,
    directory + 40,
    section + 8,
    section + 16,
    section + 52,
    section + 60,
  ];
  let start = 0;
  for (const offset of [...skip, source.resource]) {
    assert.ok(
      input.subarray(start, offset).equals(output.subarray(start, offset)),
      'Unexpected PE changes',
    );
    start = offset + 4;
  }
  assert.ok(
    input.subarray(source.reloc).equals(output.subarray(child.reloc)),
    'Relocation bytes changed',
  );
}

function inspect(entries) {
  const groups = Resource.IconGroupEntry.fromEntries(entries);
  const versions = Resource.VersionInfo.fromEntries(entries);
  assert.deepEqual(
    groups.map((g) => [g.id, g.lang]),
    [[1, 1033]],
    'Unexpected icon group',
  );
  assert.deepEqual(
    entries.filter((e) => e.type === 16).map((e) => [e.id, e.lang]),
    [[1, 1033]],
    'Unexpected version resource',
  );
  const version = versions[0];
  assert.deepEqual(version.getAvailableLanguages(), [language]);
  assert.deepEqual(version.getAllLanguagesForStringValues(), [language]);
  const icons = entries.filter((e) => e.type === 3);
  const group = groups[0];
  assert.equal(icons.length, group.icons.length, 'Unreferenced launcher icon');
  const files = group.icons.map(({ iconID, dataSize }) => {
    const image = icons.find((e) => e.id === iconID && e.lang === group.lang);
    assert.equal(image?.bin.byteLength, dataSize, 'Missing launcher icon');
    return image;
  });
  assert.equal(new Set(files).size, icons.length, 'Repeated launcher icon');
  const other = entries
    .filter((e) => ![3, 14, 16].includes(e.type))
    .map(({ type, id, lang, codepage, bin }) => [
      type,
      id,
      lang,
      codepage,
      digest(Buffer.from(bin)),
    ]);
  return { group, version, files, other };
}

function applyVersion(version, settings) {
  const {
    ProductName,
    FileDescription,
    CompanyName,
    LegalCopyright,
    OriginalFilename,
    InternalName,
    version: text,
  } = settings;
  assert.equal(
    version.getStringValues(language).OriginalFilename,
    'electron.exe',
    'Expected stock Electron launcher',
  );
  const [a, b, c, d] = text.split('.').map(Number);
  const fields = {
    ProductName,
    FileDescription,
    CompanyName,
    LegalCopyright,
    OriginalFilename,
    InternalName,
  };
  const strings = {
    ...version.getStringValues(language),
    ...fields,
    FileVersion: text,
    ProductVersion: text,
  };
  const ms = a * 65536 + b,
    ls = c * 65536 + d;
  const fixed = {
    ...version.fixedInfo,
    fileVersionMS: ms,
    productVersionMS: ms,
    fileVersionLS: ls,
    productVersionLS: ls,
  };
  version.setFileVersion(text, language.lang);
  version.setProductVersion(text, language.lang);
  version.setStringValues(language, fields);
  return { strings, fixed };
}

function verifyIcons({ group, files }, images) {
  assert.equal(files.length, images.length);
  for (const [i, png] of images.entries()) {
    const { width, height, planes, bitCount, colors } = group.icons[i];
    assert.deepEqual(
      [width || 256, height || 256, planes, bitCount, colors],
      [png.width, png.height, 1, 32, 0],
    );
    assert.ok(
      Buffer.from(files[i].bin).equals(Buffer.from(png.bin)),
      'Launcher pixels changed',
    );
  }
}

/** Brand only an audited unsigned Electron launcher. The caller validates the private identity. */
export function windowsLauncher(bytes, ico, settings) {
  assert.equal(digest(ico), settings.iconSha256, 'Launcher icon changed');
  const images = artwork(ico);
  const exe = NtExecutable.from(bytes);
  const source = layout(exe);
  const resources = NtExecutableResource.from(exe);
  const { group, version, other } = inspect(resources.entries);
  const expected = applyVersion(version, settings);
  Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries,
    group.id,
    group.lang,
    images,
  );
  version.outputToResourceEntries(resources.entries);
  resources.outputResource(exe);
  // pe-library relocates the following section but leaves this aggregate at its old size.
  exe.newHeader.optionalHeader.sizeOfInitializedData = initialized(exe);
  const result = Buffer.from(exe.generate());
  const readback = NtExecutable.from(result);
  unchanged(bytes, result, readback, source, layout(readback));
  const checked = inspect(NtExecutableResource.from(readback).entries);
  assert.deepEqual(checked.other, other, 'Unrelated launcher resource changed');
  assert.deepEqual(checked.version.fixedInfo, expected.fixed);
  assert.deepEqual(checked.version.getStringValues(language), expected.strings);
  verifyIcons(checked, images);
  return result;
}
