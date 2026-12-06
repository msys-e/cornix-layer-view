import type { Transport } from './transport';

export const REPORT_SIZE = 32;

export function assertAllowed(b: Uint8Array): void {
  if (!b || b.length !== REPORT_SIZE) throw new Error('送信データは 32 バイトである必要があります');
  const c = b[0];
  if (c === 0x01 || c === 0x11) return;
  if (c === 0x12 && b[3] >= 1 && b[3] <= 28) return;
  if (c === 0x02 && b[1] === 0x03) return;
  if (c === 0x0C || c === 0x0D) return;
  if (c === 0x0E && b[3] >= 1 && b[3] <= 28) return;
  if (c === 0xFE && b[1] === 0x0D && (b[2] === 0x00 || b[2] === 0x01 || b[2] === 0x03)) return;
  if (c === 0xFE && (b[1] === 0x00 || b[1] === 0x03 || b[1] === 0x05 || b[1] === 0x06 || b[1] === 0x07)) return;
  throw new Error('許可されていない命令です: ' + b[0].toString(16) + ' ' + b[1].toString(16));
}

interface Job {
  b: Uint8Array;
  res: (d: Uint8Array) => void;
  rej: (e: unknown) => void;
  lenient: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

export class Link {
  private readonly timeoutMs: number;
  private q: Job[] = [];
  private cur: Job | null = null;
  private closed: unknown = null;
  private draining = false;

  constructor(private readonly t: Transport, opts?: { timeoutMs?: number }) {
    this.timeoutMs = opts?.timeoutMs || 1000;
    t.onReport = (d) => this.onReport(d);
  }

  // A lenient request that times out rejects only itself. The list tabs are optional, so an unanswered
  // read must not close the link that the key-state polling still needs.
  request(bytes: ArrayLike<number>, opts?: { lenient?: boolean }): Promise<Uint8Array> {
    const b = new Uint8Array(REPORT_SIZE);
    b.set(bytes);
    assertAllowed(b);
    if (this.closed) return Promise.reject(this.closed);
    return new Promise((res, rej) => {
      this.q.push({ b, res, rej, lenient: !!opts?.lenient });
      this.pump();
    });
  }

  // Replies to a previous page's requests can still be queued when a reloaded page opens the
  // device; pairing them with new requests would shift every answer by one.
  drain(ms: number): Promise<void> {
    this.draining = true;
    return new Promise((res) => setTimeout(() => { this.draining = false; res(); }, ms));
  }

  abort(err: unknown): void {
    this.fail(err);
  }

  private pump(): void {
    if (this.cur || !this.q.length) return;
    const job = this.q.shift()!;
    this.cur = job;
    job.timer = setTimeout(() => {
      const err = new Error('キーボードから応答がありません');
      if (!job.lenient) return this.fail(err);
      this.cur = null;
      job.rej(err);
      this.pump();
    }, this.timeoutMs);
    try {
      Promise.resolve(this.t.write(job.b)).catch((e) => this.fail(e));
    } catch (e) {
      this.fail(e);
    }
  }

  private matches(b: Uint8Array, d: Uint8Array): boolean {
    if (b[0] === 0xFE) return true;
    if (d[0] !== b[0]) return false;
    if (b[0] === 0x12 || b[0] === 0x0E) return d[1] === b[1] && d[2] === b[2] && d[3] === b[3];
    if (b[0] === 0x02) return d[1] === b[1];
    return true;
  }

  private onReport(d: Uint8Array): void {
    const job = this.cur;
    if (!job || this.draining) return;
    if (!this.matches(job.b, d)) return;
    clearTimeout(job.timer);
    this.cur = null;
    job.res(Uint8Array.from(d));
    this.pump();
  }

  private fail(err: unknown): void {
    this.closed = err;
    if (this.cur) {
      clearTimeout(this.cur.timer);
      this.cur.rej(err);
      this.cur = null;
    }
    for (const j of this.q) j.rej(err);
    this.q = [];
  }
}
