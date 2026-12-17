/** The message of the RangeError `call` throws, 'no error' when it returns, or any other error as text. */
export function refusal(call: () => unknown): string {
  try {
    call();
    return 'no error';
  } catch (error) {
    return error instanceof RangeError ? error.message : String(error);
  }
}
