import type {
  RawAlert,
  SourceAdapter,
} from '../../../src/sources/source-adapter';
import { InMemoryAlertStore } from '../../../src/alerts/in-memory-alert-store';
import { Normalizer } from '../../../src/alerts/normalizer.service';
import { QualityChecker } from '../../../src/quality/quality-checker.service';
import type { DeliveryService } from '../../../src/delivery/delivery.service';
import { RelevanceFilter } from '../../../src/relevance/relevance-filter.service';
import { InMemoryUserStore } from '../../../src/users/in-memory-user-store';

const raw: RawAlert = {
  externalId: 'abc',
  source: 'Test',
  hazard: ' Earthquake ',
  type: 'earthquake',
  severity: 'Minor',
  area: { type: 'Point', coordinates: [-118, 52.9] },
  message: ' Small earthquake ',
  guidance: '',
  issuedAt: 1796008061480,
};

function source(alerts: RawAlert[]): SourceAdapter {
  return { name: 'Test', fetch: () => Promise.resolve(alerts) };
}

function setUp(...adapters: SourceAdapter[]) {
  const store = new InMemoryAlertStore();
  // Gemini is not set up in these tests.
  const checker = new QualityChecker({
    review: () => Promise.resolve(undefined),
  });
  const users = new InMemoryUserStore();
  const deliver = jest.fn(() => Promise.resolve());
  const normalizer = new Normalizer(
    adapters,
    store,
    checker,
    new RelevanceFilter(users),
    { deliver } as unknown as DeliveryService,
  );
  return { store, checker, users, deliver, normalizer };
}

describe('Normalizer', () => {
  it('converts a raw alert to the common format', () => {
    const { normalizer } = setUp();

    const alert = normalizer.normalize(raw);

    expect(alert).toMatchObject({
      externalId: 'abc',
      hazard: 'Earthquake',
      message: 'Small earthquake',
      issuedAt: new Date(1796008061480),
    });
    expect(alert.id).toBeDefined();
  });

  it.each([{ externalId: '' }, { issuedAt: 'not a date' }])(
    'rejects invalid data: %o',
    (change) => {
      const { normalizer } = setUp();

      expect(() => normalizer.normalize({ ...raw, ...change })).toThrow(
        'Invalid alert',
      );
    },
  );

  it('saves a repeated alert only once', async () => {
    const { store, normalizer } = setUp(source([raw, raw]));

    await normalizer.ingest();
    await normalizer.ingest();

    await expect(store.findLatest(10)).resolves.toHaveLength(1);
  });

  it('does not duplicate alerts when runs overlap', async () => {
    const { store, normalizer } = setUp(source([raw]));

    await Promise.all([normalizer.ingest(), normalizer.ingest()]);

    await expect(store.findLatest(10)).resolves.toHaveLength(1);
  });

  it('keeps going when one source fails', async () => {
    const broken: SourceAdapter = {
      name: 'Broken',
      fetch: () => Promise.reject(new Error('offline')),
    };
    const { store, normalizer } = setUp(broken, source([raw]));

    await normalizer.ingest();

    await expect(store.findLatest(10)).resolves.toHaveLength(1);
  });

  it('adds a quality report to a new alert', async () => {
    const { store, normalizer } = setUp(source([raw]));

    await normalizer.ingest();

    const [alert] = await store.findLatest(10);
    expect(alert.qualityReport?.missing).toEqual(['guidance']);
  });

  it('saves all alerts before checking their quality', async () => {
    const second = { ...raw, externalId: 'def' };
    const { store, checker, normalizer } = setUp(source([raw, second]));
    const savedAtCheck: number[] = [];
    jest.spyOn(checker, 'check').mockImplementation(async () => {
      savedAtCheck.push((await store.findLatest(10)).length);
      return { missing: [], confusing: [], usedGemini: false };
    });

    await normalizer.ingest();

    expect(savedAtCheck).toEqual([2, 2]);
  });

  it('delivers a new alert only to matching users', async () => {
    const { users, deliver, normalizer } = setUp(source([raw]));
    const preference = {
      location: { type: 'Point' as const, coordinates: [-118, 52.9] },
      radiusKm: 10,
      minSeverity: 'Minor' as const,
      alertTypes: [],
    };
    const near = { id: 'near', preference };
    await users.save(near);
    await users.save({
      id: 'picky',
      preference: { ...preference, minSeverity: 'Extreme' },
    });

    await normalizer.ingest();
    await normalizer.ingest();

    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledWith(
      expect.objectContaining({ externalId: 'abc' }),
      [near],
      [],
    );
  });

  it('hands the replaced alert to delivery with an update', async () => {
    const feed: RawAlert[] = [raw];
    const { users, deliver, normalizer } = setUp(source(feed));
    await users.save({
      id: 'near',
      preference: {
        location: { type: 'Point', coordinates: [-118, 52.9] },
        radiusKm: 10,
        minSeverity: 'Minor',
        alertTypes: [],
      },
    });
    await normalizer.ingest();

    feed.splice(0, 1, { ...raw, externalId: 'new', replaces: ['abc'] });
    await normalizer.ingest();

    expect(deliver).toHaveBeenLastCalledWith(
      expect.objectContaining({ externalId: 'new' }),
      expect.anything(),
      [expect.objectContaining({ externalId: 'abc' })],
    );
  });

  it('replaces an older alert with its update', async () => {
    const update = {
      ...raw,
      externalId: 'new',
      replaces: ['abc'],
      issuedAt: raw.issuedAt,
    };
    const { store, normalizer } = setUp(source([raw, update, raw]));

    await normalizer.ingest();

    const alerts = await store.findLatest(10);
    expect(alerts.map((a) => a.externalId)).toEqual(['new']);
  });

  it('removes a cancelled alert without delivering it', async () => {
    const cancel = {
      ...raw,
      externalId: 'cancel',
      replaces: ['abc'],
      cancelled: true,
    };
    const feed = [raw];
    const { store, deliver, normalizer } = setUp(source(feed));
    await normalizer.ingest();

    feed.splice(0, 1, cancel);
    await normalizer.ingest();

    await expect(store.findLatest(10)).resolves.toEqual([]);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('keeps one copy of an alert that two feeds share', async () => {
    const { store, normalizer } = setUp(
      source([raw]),
      source([{ ...raw, source: 'Other feed' }]),
    );

    await normalizer.ingest();

    await expect(store.findLatest(10)).resolves.toHaveLength(1);
  });

  it('checks the most severe alerts first', async () => {
    const severe = { ...raw, externalId: 'big', severity: 'Extreme' as const };
    const { checker, normalizer } = setUp(source([raw, severe]));
    const check = jest.spyOn(checker, 'check');

    await normalizer.ingest();

    expect(check.mock.calls.map(([a]) => a.externalId)).toEqual(['big', 'abc']);
  });

  it('does not wait for a slow source before fetching others again', async () => {
    const slow: SourceAdapter = {
      name: 'Slow',
      fetch: () => new Promise(() => undefined),
    };
    const fast = jest.fn(() => Promise.resolve([]));
    const { normalizer } = setUp(slow, { name: 'Fast', fetch: fast });

    void normalizer.ingest();
    await new Promise((resolve) => setImmediate(resolve));
    void normalizer.ingest();

    expect(fast).toHaveBeenCalledTimes(2);
  });

  it('finishes alerts left unchecked by the last run', async () => {
    const { store, checker, normalizer } = setUp();
    await store.addIfNew(normalizer.normalize(raw));
    const check = jest.spyOn(checker, 'check');

    await normalizer.start();
    await normalizer.start();

    expect(check).toHaveBeenCalledTimes(1);
    const [alert] = await store.findLatest(10);
    expect(alert.qualityReport).toBeDefined();
  });

  it('still checks saved alerts when a later save fails', async () => {
    const second = { ...raw, externalId: 'def' };
    const { store, checker, normalizer } = setUp(source([raw, second]));
    const save = store.addIfNew.bind(store);
    jest
      .spyOn(store, 'addIfNew')
      .mockImplementationOnce(save)
      .mockRejectedValueOnce(new Error('database down'));
    const check = jest.spyOn(checker, 'check');

    await normalizer.ingest();

    expect(check).toHaveBeenCalledTimes(1);
  });

  it('processes the other alerts when one fails', async () => {
    const second = { ...raw, externalId: 'def' };
    const { store, deliver, users, normalizer } = setUp(source([raw, second]));
    await users.save({
      id: 'near',
      preference: {
        location: { type: 'Point', coordinates: [-118, 52.9] },
        radiusKm: 10,
        minSeverity: 'Minor',
        alertTypes: [],
      },
    });
    jest
      .spyOn(store, 'update')
      .mockRejectedValueOnce(new Error('database down'));

    await normalizer.ingest();

    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('skips an invalid alert and saves the rest', async () => {
    const { store, normalizer } = setUp(
      source([{ ...raw, externalId: '' }, raw]),
    );

    await normalizer.ingest();

    await expect(store.findLatest(10)).resolves.toHaveLength(1);
  });
});
