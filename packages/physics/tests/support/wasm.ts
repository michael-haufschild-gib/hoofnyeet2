/**
 * The parts of the WebAssembly global the tests watch. TypeScript declares
 * it with the DOM types, which physics and its tests compile without.
 */

/** WebAssembly.instantiate, Memory and CompileError, as far as the tests use them. */
export interface WasmGlobal {
  instantiate(
    bytes: unknown,
    imports?: unknown,
  ): Promise<{ instance: { exports: Record<string, unknown> } }>;
  readonly Memory: abstract new (...args: never[]) => {
    readonly buffer: ArrayBuffer;
  };
  readonly CompileError: new (message: string) => Error;
}

/** The WebAssembly global of this process. */
export const wasm: WasmGlobal = Reflect.get(globalThis, 'WebAssembly');
