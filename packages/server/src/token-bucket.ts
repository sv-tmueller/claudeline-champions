/** `burst` at once, and `perSecond` more as time goes. */
export interface Rate {
  perSecond: number;
  burst: number;
}

/** What is left of a `Rate`. It reads no clock: the caller passes the time in milliseconds. */
export class TokenBucket {
  private readonly rate: Rate;
  private left: number;
  private last: number;

  constructor(rate: Rate, nowMs: number) {
    this.rate = rate;
    this.left = rate.burst;
    this.last = nowMs;
  }

  /** What is left now, a part of one included. */
  at(nowMs: number): number {
    this.left = Math.min(this.rate.burst, this.left + (Math.max(0, nowMs - this.last) * this.rate.perSecond) / 1000);
    this.last = nowMs;
    return this.left;
  }

  /** Takes one, or gives false when none is left. */
  take(nowMs: number): boolean {
    if (this.at(nowMs) < 1) return false;
    this.left -= 1;
    return true;
  }
}
