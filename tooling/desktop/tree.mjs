import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  createReadStream,
  fchmodSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readlinkSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { digest, pretty } from '../portable/identity.mjs';
import { compareText, relativeModule } from '../portable/source.mjs';

/** Missing folders may be created during a build. A link never counts as a folder. */
export function distributionFolder(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return false;
  assert.ok(stat.isDirectory(), 'Unsafe distribution directory ' + path);
  return true;
}

function visit(root, parent, tree) {
  for (const entry of readdirSync(parent)) {
    const path = join(parent, entry);
    const name = relativeModule(root, path);
    const stat = lstatSync(path);
    const mode = stat.mode & 0o7777;
    if (stat.isDirectory()) {
      tree.set(name, { kind: 'dir', mode });
      visit(root, path, tree);
      continue;
    }
    assert.equal(stat.nlink, 1, 'Hard link ' + name);
    if (stat.isSymbolicLink()) {
      tree.set(name, { kind: 'link', link: readlinkSync(path) });
      continue;
    }
    assert.ok(stat.isFile(), 'Unsafe distribution file ' + name);
    tree.set(name, {
      kind: 'file',
      mode,
      chunks: () => createReadStream(path),
    });
  }
}

/** Traverse real entries only. Recursive readdir can descend through framework aliases. */
export function inspectTree(root) {
  assert.ok(distributionFolder(root), 'Missing directory ' + root);
  const tree = new Map();
  visit(root, root, tree);
  return tree;
}

// A framework binary alone is hundreds of MB. Hash chunks as they pass without
// buffering another copy or re-extracting the distribution during an audit.
async function recordFile(node, output) {
  const hash = createHash('sha256');
  const fd = output ? openSync(output, 'wx', node.mode) : undefined;
  let bytes = 0;
  try {
    for await (const part of node.chunks()) {
      bytes += part.length;
      hash.update(part);
      if (fd !== undefined) writeFileSync(fd, part);
    }
    if (fd !== undefined) fchmodSync(fd, node.mode);
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  return [node.mode, bytes, hash.digest('hex')];
}

async function details(node, output) {
  if (node.kind === 'file') return recordFile(node, output);
  if (node.kind === 'link') {
    if (output) symlinkSync(node.link, output);
    return [node.link];
  }
  if (output) {
    mkdirSync(output);
    chmodSync(output, node.mode);
  }
  return [node.mode];
}

/** Hash exact bytes, paths, modes, directory presence and link text. Optionally materialize a fresh tree. */
export async function runtimeFingerprint(tree, output, transfer) {
  if (output) mkdirSync(output);
  const rows = [];
  for (const [name, node] of tree) {
    const path = output ? join(output, name) : undefined;
    rows.push([name, node.kind, ...(await details(node, path))]);
  }
  rows.sort((a, b) => compareText(a[0], b[0]));
  // Windows file transfers drop POSIX mode bits. Keep the complete path and byte list as well.
  if (transfer)
    for (const [name, kind, , size, sha256] of rows) {
      if (kind === 'dir') continue;
      assert.equal(kind, 'file', 'Cannot transfer links in a Windows package');
      transfer.push({ name, size, sha256 });
    }
  return { count: rows.length, digest: digest(pretty(rows)) };
}
