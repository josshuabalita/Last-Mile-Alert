import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';

const LIFETIME_MS = 10 * 60_000;
const RESEND_MS = 60_000;
const MAX_TRIES = 5;

interface Pending {
  code: string;
  sentAt: number;
  tries: number;
}

/** One-time codes. Kept in memory, so a restart only means asking again. */
@Injectable()
export class SignInCodes {
  private readonly pending = new Map<string, Pending>();

  /** Returns nothing if one was sent less than a minute ago. */
  create(key: string, now = Date.now()): string | undefined {
    const last = this.pending.get(key);
    if (last && now - last.sentAt < RESEND_MS) return undefined;
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    this.pending.set(key, { code, sentAt: now, tries: 0 });
    return code;
  }

  /** A code works once, for 10 minutes and a few tries. */
  use(key: string, code: string, now = Date.now()): boolean {
    const entry = this.pending.get(key);
    if (!entry || now - entry.sentAt > LIFETIME_MS) return false;
    if (entry.tries >= MAX_TRIES) return false;
    entry.tries++;
    if (entry.code !== code) return false;
    this.pending.delete(key);
    return true;
  }

  /** For a code that could not be sent. */
  forget(key: string): void {
    this.pending.delete(key);
  }
}
