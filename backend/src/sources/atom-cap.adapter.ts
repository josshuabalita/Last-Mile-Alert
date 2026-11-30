import { XMLParser } from 'fast-xml-parser';
import { CapFiles, fetchText } from './cap/cap-files';
import type { RawAlert, SourceAdapter } from './source-adapter';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  removeNSPrefix: true,
  isArray: (name) => ['entry', 'link', 'category'].includes(name),
});

interface Entry {
  link?: { href?: string; type?: string }[];
  category?: { term?: string }[];
}

/** Reads an Atom feed whose entries link to CAP files. */
export class AtomCapAdapter implements SourceAdapter {
  private readonly files: CapFiles;

  constructor(
    readonly name: string,
    private readonly feedUrl: string,
    /** Only files from this domain are downloaded. */
    private readonly domain: string,
  ) {
    this.files = new CapFiles(name);
  }

  async fetch(): Promise<RawAlert[]> {
    const { feed } = parser.parse(await fetchText(this.feedUrl)) as {
      feed?: { entry?: Entry[] };
    };
    if (feed === undefined) {
      throw new Error(`${this.name} did not return an Atom feed`);
    }

    const urls = (feed.entry ?? [])
      .filter((entry) => !isTest(entry))
      .flatMap((entry) => this.capUrl(entry) ?? []);
    // Both languages of an alert link to the same file.
    const unique = [...new Set(urls)];
    this.files.keepOnly(unique);
    return this.files.load(unique);
  }

  private capUrl(entry: Entry): string | undefined {
    const links = entry.link ?? [];
    const link =
      links.find((l) => l.type?.includes('common-alerting-protocol')) ??
      links.find((l) => /\.(xml|cap)$/i.test(l.href ?? ''));
    if (!link?.href) return undefined;

    const url = new URL(link.href, this.feedUrl);
    url.protocol = 'https:';
    const trusted =
      url.hostname === this.domain || url.hostname.endsWith(`.${this.domain}`);
    return trusted ? url.href : undefined;
  }
}

/** Skips test messages early to save downloads. */
function isTest(entry: Entry): boolean {
  return (entry.category ?? []).some((c) =>
    ['status=Test', 'test'].includes(c.term ?? ''),
  );
}
