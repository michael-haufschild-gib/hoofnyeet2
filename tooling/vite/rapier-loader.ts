/**
 * Browser half of the loader. wasmAsset compiles this into Rapier's lazy
 * module. It owns no engine types and runs no physics on the page.
 */
type Compile = (
  source: Response | WebAssembly.Module,
  imports: WebAssembly.Imports,
) => Promise<WebAssembly.WebAssemblyInstantiatedSource>;

const CONTACT = 'kiln-first-contact';
const rehearsal =
  typeof self !== 'undefined' &&
  typeof document === 'undefined' &&
  self.name === CONTACT;
let compiled: WebAssembly.Module | null = null;

/** Uses the one fetched module in a second realm, with its own imports and memory. */
export async function loadRapierWasm(
  url: string,
  compile: Compile,
  imports: WebAssembly.Imports,
) {
  if (rehearsal) {
    if (!compiled) throw new Error('Missing contact module.');
    return compile(compiled, imports);
  }
  const request = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Physics engine timed out. Try again.'));
      request.abort();
    }, 20_000);
  });
  try {
    const pending = fetch(url, { signal: request.signal }).then((response) => {
      if (request.signal.aborted) throw new Error('Physics request expired.');
      return compile(response, imports);
    });
    const result = await Promise.race([timeout, pending]);
    compiled = result.module;
    return result;
  } finally {
    clearTimeout(timer);
  }
}

/** Browser engines can share the compiled first-contact paths across instances.
 * The entry URL comes from the world so the worker runs that same lazy chunk. */
export function bindRapierContacts(
  entry: ImportMeta,
  step: () => Promise<void>,
) {
  if (rehearsal) {
    self.onmessage = ({ data }: MessageEvent<unknown>) => {
      self.onmessage = null;
      if (!(data instanceof WebAssembly.Module)) return;
      compiled = data;
      void step().then(
        () => self.postMessage(true),
        () => self.postMessage(false),
      );
    };
  }
  return () => {
    const module = compiled;
    compiled = null;
    if (
      !module ||
      typeof Worker !== 'function' ||
      typeof requestIdleCallback !== 'function' ||
      typeof cancelIdleCallback !== 'function'
    )
      return null;
    return whenIdle(entry.url, module);
  };
}

// The first idle turn after a busy load can be shorter than the dispatch
// itself. At most eight turns share the same half-second deadline.
function whenIdle(url: string, module: WebAssembly.Module) {
  const expires = performance.now() + 500;
  let stop: (() => void) | null = null;
  let turns = 8;
  let ticket: number | undefined = requestIdleCallback(dispatch, {
    timeout: 500,
  });
  function dispatch(slot: IdleDeadline) {
    ticket = undefined;
    const left = expires - performance.now();
    if (slot.didTimeout || left < 2) return;
    if (slot.timeRemaining() >= 2) {
      stop = firstContact(url, module);
      return;
    }
    turns -= 1;
    if (turns > 0) ticket = requestIdleCallback(dispatch, { timeout: left });
  }
  return () => {
    if (ticket !== undefined) {
      cancelIdleCallback(ticket);
      // Retry may use the same engine. No worker has claimed this module yet.
      compiled ??= module;
    }
    ticket = undefined;
    stop?.();
  };
}

// Policy, module workers, cloning and memory limits vary. The page already
// has a working instance and never waits for a reply.
function firstContact(url: string, module: WebAssembly.Module) {
  let worker: Worker | null = null;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (!worker) return;
    clearTimeout(deadline);
    worker.terminate();
    worker = null;
  };
  try {
    worker = new Worker(url, { type: 'module', name: CONTACT });
    worker.onmessage = worker.onmessageerror = finish;
    worker.onerror = (event) => {
      event.preventDefault();
      finish();
    };
    deadline = setTimeout(finish, 1500);
    worker.postMessage(module);
    return finish;
  } catch {
    finish();
    return null;
  }
}
