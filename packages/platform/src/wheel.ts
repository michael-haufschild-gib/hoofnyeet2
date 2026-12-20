type Turn = Pick<
  WheelEvent,
  | 'deltaX'
  | 'deltaY'
  | 'deltaMode'
  | 'timeStamp'
  | 'altKey'
  | 'ctrlKey'
  | 'metaKey'
  | 'defaultPrevented'
>;

/** A scroll in either direction can be a tap, including a reversal inside the previous scroll's tail. */
export class WheelStrokes {
  private direction = 0;
  private last = 0;
  private amount = 0;

  /** Ignore zoom and horizontal pans. Consume trackpad inertia without sending a string of phantom taps. */
  read(event: Turn): 'tap' | 'tail' | 'pass' {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return 'pass';
    const { deltaX, deltaY, deltaMode, timeStamp } = event;
    const amount = Math.abs(deltaY);
    if (!amount || amount < Math.abs(deltaX)) return 'pass';
    const direction = Math.sign(deltaY);
    const elapsed = timeStamp - this.last;
    // A physical notch can repeat at a constant line or pixel distance.
    const notch =
      deltaMode !== 0 ||
      (amount >= 40 && amount === this.amount && elapsed >= 33);
    const tail =
      !notch && this.direction === direction && elapsed >= 0 && elapsed < 85;
    this.direction = direction;
    this.last = timeStamp;
    this.amount = amount;
    return tail ? 'tail' : 'tap';
  }

  /** A new screen or focus always starts a fresh gesture. */
  clear() {
    this.direction = 0;
  }
}
