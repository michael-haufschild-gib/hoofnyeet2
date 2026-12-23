import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Data,
  Format,
  NtExecutable,
  NtExecutableResource,
  Resource,
} from 'resedit';
import { desktopLauncherFiles, LAUNCHER_ART } from '../../build/launcher.mjs';
import { repo } from '../../portable/source.mjs';

const art = desktopLauncherFiles(readFileSync(join(repo, LAUNCHER_ART)));

// Model the unsigned x64 resource and relocation tables without any application code.
function image(ico) {
  const exe = NtExecutable.createEmpty(false, false);
  const res = NtExecutableResource.from(exe);
  res.replaceResourceEntryFromString(
    24,
    1,
    1033,
    '<assembly manifestVersion="1.0"/>',
  );
  res.replaceResourceEntryFromString(10, 7, 1033, 'unrelated data');
  const icons = Data.IconFile.from(ico)
    .icons.slice(0, 3)
    .map((item) => item.data);
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, icons);
  const v = Resource.VersionInfo.create(1033, { fileType: 1 }, [
    {
      lang: 1033,
      codepage: 1200,
      values: {
        OriginalFilename: 'electron.exe',
        ProductName: 'Electron',
        SquirrelAwareVersion: '1',
      },
    },
  ]);
  v.setFileVersion('45.8.2.0');
  v.setProductVersion('45.8.2.0');
  v.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  // The relocation block consists entirely of IMAGE_REL_BASED_ABSOLUTE padding.
  const buffer = Buffer.alloc(exe.getFileAlignment());
  buffer.writeUInt32LE(buffer.length, 4);
  const info = {
    ...exe.getAllSections()[0].info,
    name: '.reloc',
    virtualSize: buffer.length,
    sizeOfRawData: buffer.length,
    characteristics: 0x42000040,
  };
  exe.setSectionByEntry(Format.ImageDirectoryEntry.BaseRelocation, {
    info,
    data: buffer.buffer,
  });
  res.outputResource(exe);
  exe.newHeader.optionalHeader.sizeOfInitializedData = exe
    .getAllSections()
    .reduce((a, s) => a + s.info.sizeOfRawData, 0);
  return Buffer.from(exe.generate());
}

/** Provide a fresh unsigned parent and the genuine game launcher art for Windows cases only. */
export async function windowsFixture() {
  const ico = Buffer.from((await art).get('app/buttercup.ico'));
  return { ico, launcher: image(ico) };
}
