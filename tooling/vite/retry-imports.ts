import { posix } from 'node:path';
import { parseSync, type Plugin } from 'vite';

// A failed dynamic import can stay rejected for the life of the document.
// Keep a successful retry on the same URL for every subsequent level.
const RETRY = `
var __moduleMisses;
function __loadModule(id, first) {
  const attempt = __moduleMisses?.[id] ?? 0;
  const work = attempt ? __retryModule(id, attempt) : first();
  return work.catch(error => {
    (__moduleMisses ??= [])[id] = attempt + 1;
    if (!attempt) throw error;
    const unavailable = new Error('Game code unavailable', { cause: error });
    unavailable.name = 'ChunkLoadError';
    throw unavailable;
  });
}
`;

function repair(source: string, filename: string, files: readonly string[]) {
  const targets = new Set(files);
  const { dynamicImports } = parseSync(filename, source).module;
  const dir = posix.dirname(filename);
  const aliases: string[] = [];
  let code = source;
  for (const { start, end, moduleRequest } of dynamicImports.reverse()) {
    const path = source.slice(moduleRequest.start, moduleRequest.end);
    const file = posix.join(dir, path.slice(1, -1));
    const id = files.indexOf(file);
    if (id < 0) continue;
    targets.delete(file);
    const call = source.slice(start, end);
    const alias = JSON.stringify(path.slice(1, -1) + '?retry=');
    aliases[id] = `case ${id}: return import(${alias} + (n >>> 0));`;
    code =
      code.slice(0, start) +
      `__loadModule(${id}, () => ${call})` +
      code.slice(end);
  }
  if (targets.size)
    throw new Error('[AGENT FIX]: check lazy import syntax in ' + filename);
  // Vite associates a preload list with the last import before its marker.
  // Keep all fallback import expressions after the original calls.
  return (
    code +
    RETRY +
    `function __retryModule(id,n){switch(id){${aliases.join('')}}}`
  );
}

/** Keep Vite's literal imports and parallel preloads. Only a user retry after a
 * rejected module gets a fresh URL. The HTML shell reloads its stylesheet too. */
export function retryImports(): Plugin {
  return {
    name: 'kiln-retry-imports',
    apply: 'build',
    renderChunk: {
      order: 'post',
      handler(source, chunk, { format }) {
        if (format !== 'es' || chunk.isEntry) return;
        const files = chunk.dynamicImports.filter(
          (file) => file !== chunk.fileName,
        );
        if (!files.length) return;
        return { code: repair(source, chunk.fileName, files), map: null };
      },
    },
  };
}
