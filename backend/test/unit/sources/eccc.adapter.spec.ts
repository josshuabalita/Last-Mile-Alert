import { EcccAdapter } from '../../../src/sources/eccc.adapter';
import { capXml } from '../../fixtures/cap';

const folder = (date: string) =>
  `https://dd.weather.gc.ca/${date}/WXO-DD/alerts/cap/`;
const YESTERDAY = folder('20261129');
const TODAY = folder('20261130');
const OFFICE = `${TODAY}20261130/CWWG/`;
const OLD_OFFICE = `${YESTERDAY}20261129/CWWG/`;

const listing = (...names: string[]) =>
  [
    '<a href="?C=N;O=D">Name</a><a href="/today/alerts/">Parent</a>',
    ...names.map((name) => `<a href="${name}">${name}</a>`),
  ].join('\n');

function hourPages(office: string, hours: string[]) {
  return Object.fromEntries(
    hours.flatMap((hour) => [
      [`${office}${hour}/`, listing(`${hour}.cap`)],
      [
        `${office}${hour}/${hour}.cap`,
        capXml({ identifier: `urn:oid:${hour}` }),
      ],
    ]),
  );
}

describe('EcccAdapter', () => {
  let pages: Record<string, string>;
  let requested: string[];

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z') });
    pages = {
      [YESTERDAY]: listing('20261129/'),
      [`${YESTERDAY}20261129/`]: listing('CWWG/'),
      [OLD_OFFICE]: listing('23/'),
      ...hourPages(OLD_OFFICE, ['23']),
      [TODAY]: listing('20261130/'),
      [`${TODAY}20261130/`]: listing('CWWG/'),
      [OFFICE]: listing('01/', '02/', '03/'),
      ...hourPages(OFFICE, ['01', '02', '03']),
    };
    requested = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      requested.push(url as string);
      const page = pages[url as string];
      return Promise.resolve(new Response(page, { status: page ? 200 : 404 }));
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const ids = async (adapter = new EcccAdapter()) =>
    (await adapter.fetch()).map((alert) => alert.externalId);

  it('reads yesterday and today, oldest first', async () => {
    await expect(ids()).resolves.toEqual([
      'urn:oid:23',
      'urn:oid:01',
      'urn:oid:02',
      'urn:oid:03',
    ]);
  });

  it('reads yesterday when today has no folder yet', async () => {
    delete pages[TODAY];

    await expect(ids()).resolves.toEqual(['urn:oid:23']);
  });

  it('fails when no folder can be found', async () => {
    delete pages[TODAY];
    delete pages[YESTERDAY];

    await expect(ids()).rejects.toThrow('No alert folders');
  });

  it('later checks only the newest folders', async () => {
    const adapter = new EcccAdapter();
    await adapter.fetch();
    requested = [];

    await expect(adapter.fetch()).resolves.toHaveLength(4);

    expect(requested).not.toContain(`${OFFICE}01/`);
    expect(requested).toContain(`${OFFICE}02/`);
    expect(requested.filter((url) => url.endsWith('.cap'))).toEqual([]);
  });
});
