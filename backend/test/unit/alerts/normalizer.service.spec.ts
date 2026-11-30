import type {
  RawAlert,
  SourceAdapter,
} from '../../../src/sources/source-adapter';
import { InMemoryAlertStore } from '../../../src/alerts/in-memory-alert-store';
import { Normalizer } from '../../../src/alerts/normalizer.service';
import { QualityChecker } from '../../../src/quality/quality-checker.service';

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
    findUnclear: () => Promise.resolve(undefined),
  });
  return {
    store,
    checker,
    normalizer: new Normalizer(adapters, store, checker),
  };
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

  it('skips an invalid alert and saves the rest', async () => {
    const { store, normalizer } = setUp(
      source([{ ...raw, externalId: '' }, raw]),
    );

    await normalizer.ingest();

    await expect(store.findLatest(10)).resolves.toHaveLength(1);
  });
});
