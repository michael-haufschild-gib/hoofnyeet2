import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
/** Disposable release root with the same explicit modes as the retained products. */
export function reviewWorkspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'fury-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function put(name, value) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, value);
    chmodSync(path, 0o644);
    for (
      let part = dirname(path);
      part.startsWith(root + sep);
      part = dirname(part)
    )
      chmodSync(part, 0o755);
  }
  return { root, put };
}
