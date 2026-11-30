import { Logger } from '@nestjs/common';
import type { RawAlert } from '../source-adapter';
import { parseCap } from './cap-parser';

const TIMEOUT_MS = 10_000;
const AT_ONCE = 5;
const logger = new Logger('CapFiles');

export async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}: ${url}`);
  }
  return response.text();
}

/** Downloads CAP files once each and remembers the results. */
export class CapFiles {
  private readonly cache = new Map<string, RawAlert | undefined>();

  constructor(private readonly feedName: string) {}

  /** Failed files are retried next time. Throws if all of them fail. */
  async load(urls: string[]): Promise<RawAlert[]> {
    const missing = urls.filter((url) => !this.cache.has(url));
    const failures: unknown[] = [];

    for (let i = 0; i < missing.length; i += AT_ONCE) {
      await Promise.all(
        missing.slice(i, i + AT_ONCE).map(async (url) => {
          try {
            const xml = await fetchText(url);
            this.cache.set(url, parseCap(xml, this.feedName));
          } catch (error) {
            failures.push(error);
          }
        }),
      );
    }
    if (failures.length > 0) {
      if (failures.length === missing.length) throw failures[0];
      logger.warn(
        `${this.feedName}: ${failures.length} files failed: ${String(failures[0])}`,
      );
    }
    return urls.flatMap((url) => this.cache.get(url) ?? []);
  }

  has(url: string): boolean {
    return this.cache.has(url);
  }

  /** Forgets files that are no longer listed. */
  keepOnly(urls: string[]): void {
    const wanted = new Set(urls);
    for (const url of this.cache.keys()) {
      if (!wanted.has(url)) this.cache.delete(url);
    }
  }
}
