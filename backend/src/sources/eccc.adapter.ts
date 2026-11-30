import { Injectable } from '@nestjs/common';
import { CapFiles, fetchText } from './cap/cap-files';
import type { RawAlert, SourceAdapter } from './source-adapter';

const ROOT = 'https://dd.weather.gc.ca/today/alerts/cap/';
/** The newest hour folders of each office are checked every time. */
const RECHECK = 2;

/**
 * Environment Canada publishes CAP files in folders:
 * day / office / hour / file.cap
 */
@Injectable()
export class EcccAdapter implements SourceAdapter {
  readonly name = 'Environment Canada';
  private readonly files = new CapFiles(this.name);
  /** Older folders that were fully read, with their files. */
  private readonly finished = new Map<string, string[]>();

  async fetch(): Promise<RawAlert[]> {
    const urls: string[] = [];
    const complete = new Map<string, string[]>();

    for (const day of await list(ROOT, '/')) {
      for (const office of await list(day, '/')) {
        const hours = await list(office, '/');
        for (const [index, hour] of hours.entries()) {
          const files = this.finished.get(hour) ?? (await list(hour, '.cap'));
          urls.push(...files);
          if (index < hours.length - RECHECK) complete.set(hour, files);
        }
      }
    }

    this.files.keepOnly(urls);
    const alerts = await this.files.load(urls);
    // Only skip a folder once every file in it was read.
    this.finished.clear();
    for (const [hour, files] of complete) {
      if (files.every((url) => this.files.has(url))) {
        this.finished.set(hour, files);
      }
    }
    return alerts;
  }
}

/** Links in a folder listing that end with the suffix, in name order. */
async function list(folder: string, suffix: string): Promise<string[]> {
  const html = await fetchText(folder);
  return [...html.matchAll(/href="([^"?/][^"]*)"/g)]
    .map(([, name]) => name)
    .filter((name) => name.endsWith(suffix) && !name.includes(':'))
    .sort()
    .map((name) => folder + name);
}
