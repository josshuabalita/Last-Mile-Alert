import { EcccAdapter } from '../../../src/sources/eccc.adapter';
import { capXml } from '../../fixtures/cap';

const ROOT = 'https://dd.weather.gc.ca/today/alerts/cap/';
const OFFICE = `${ROOT}20261130/CWWG/`;

const listing = (...names: string[]) =>
  [
    '<a href="?C=N;O=D">Name</a><a href="/today/alerts/">Parent</a>',
    ...names.map((name) => `<a href="${name}">${name}</a>`),
  ].join('\n');

describe('EcccAdapter', () => {
  const pages: Record<string, string> = {
    [ROOT]: listing('20261130/'),
    [`${ROOT}20261130/`]: listing('CWWG/'),
    [OFFICE]: listing('01/', '02/', '03/'),
    ...Object.fromEntries(
      ['01', '02', '03'].flatMap((hour) => [
        [`${OFFICE}${hour}/`, listing(`${hour}.cap`)],
        [
          `${OFFICE}${hour}/${hour}.cap`,
          capXml({ identifier: `urn:oid:${hour}` }),
        ],
      ]),
    ),
  };
  let requested: string[];

  beforeEach(() => {
    requested = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      requested.push(url as string);
      return Promise.resolve(new Response(pages[url as string]));
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('reads the alerts in every folder', async () => {
    const alerts = await new EcccAdapter().fetch();

    expect(alerts.map((a) => a.externalId)).toEqual([
      'urn:oid:01',
      'urn:oid:02',
      'urn:oid:03',
    ]);
  });

  it('later checks only the newest folders', async () => {
    const adapter = new EcccAdapter();
    await adapter.fetch();
    requested = [];

    await expect(adapter.fetch()).resolves.toHaveLength(3);

    expect(requested).toEqual([
      ROOT,
      `${ROOT}20261130/`,
      OFFICE,
      `${OFFICE}02/`,
      `${OFFICE}03/`,
    ]);
  });
});
