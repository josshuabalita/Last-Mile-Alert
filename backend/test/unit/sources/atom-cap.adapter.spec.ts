import { AtomCapAdapter } from '../../../src/sources/atom-cap.adapter';
import { capXml } from '../../fixtures/cap';

const FEED = 'https://alerts.example.ca/feed.atom';

function entry(href: string, term = 'status=Actual') {
  return `<entry><category term="${term}"/><link rel="alternate" href="${href}"/></entry>`;
}

function mockWeb(pages: Record<string, string>) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
    const body = pages[url as string];
    return Promise.resolve(
      new Response(body ?? '', { status: body === undefined ? 404 : 200 }),
    );
  });
}

const feed = (...entries: string[]) =>
  `<feed xmlns="http://www.w3.org/2005/Atom">${entries.join('')}</feed>`;

describe('AtomCapAdapter', () => {
  let adapter: AtomCapAdapter;

  beforeEach(() => {
    adapter = new AtomCapAdapter('Test', FEED, 'example.ca');
  });

  afterEach(() => jest.restoreAllMocks());

  it('downloads each linked file once', async () => {
    const link = 'http://files.example.ca/1.xml';
    const web = mockWeb({
      [FEED]: feed(entry(link), entry(link)),
      'https://files.example.ca/1.xml': capXml(),
    });

    await expect(adapter.fetch()).resolves.toHaveLength(1);
    await expect(adapter.fetch()).resolves.toHaveLength(1);

    // feed, file, feed
    expect(web).toHaveBeenCalledTimes(3);
  });

  it('skips tests and links to other domains', async () => {
    const web = mockWeb({
      [FEED]: feed(
        entry('https://alerts.example.ca/t.xml', 'status=Test'),
        entry('https://evil.com/a.xml'),
        entry('https://notexample.ca/a.xml'),
      ),
    });

    await expect(adapter.fetch()).resolves.toEqual([]);

    expect(web).toHaveBeenCalledTimes(1);
  });

  it('accepts an empty feed', async () => {
    mockWeb({ [FEED]: feed() });

    await expect(adapter.fetch()).resolves.toEqual([]);
  });

  it('retries a file that failed', async () => {
    const good = 'https://alerts.example.ca/good.cap';
    const bad = 'https://alerts.example.ca/bad.cap';
    const pages: Record<string, string> = {
      [FEED]: feed(entry(good), entry(bad)),
      [good]: capXml(),
    };
    mockWeb(pages);
    await expect(adapter.fetch()).resolves.toHaveLength(1);

    pages[bad] = capXml({ identifier: 'urn:oid:2' });

    await expect(adapter.fetch()).resolves.toHaveLength(2);
  });

  it('fails when every file fails', async () => {
    mockWeb({ [FEED]: feed(entry('https://alerts.example.ca/a.cap')) });

    await expect(adapter.fetch()).rejects.toThrow('404');
  });

  it('fails when the address is not a feed', async () => {
    mockWeb({ [FEED]: '<html></html>' });

    await expect(adapter.fetch()).rejects.toThrow('Atom feed');
  });
});
