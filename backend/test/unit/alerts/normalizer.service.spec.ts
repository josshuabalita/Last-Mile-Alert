import type {
  RawAlert,
  SourceAdapter,
} from '../../../src/sources/source-adapter';
import { InMemoryAlertStore } from '../../../src/alerts/in-memory-alert-store';
import { Normalizer } from '../../../src/alerts/normalizer.service';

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
  return { store, normalizer: new Normalizer(adapters, store) };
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

  it('skips an invalid alert and saves the rest', async () => {
    const { store, normalizer } = setUp(
      source([{ ...raw, externalId: '' }, raw]),
    );

    await normalizer.ingest();

    await expect(store.findLatest(10)).resolves.toHaveLength(1);
  });
});
