import type { Alert } from '../../../src/alerts/alert';
import { InMemoryAlertStore } from '../../../src/alerts/in-memory-alert-store';

function alert(id: string, issuedAt: string): Alert {
  return {
    id,
    externalId: id,
    source: 'Test',
    hazard: 'Earthquake',
    type: 'earthquake',
    severity: 'Minor',
    area: { type: 'Point', coordinates: [-118, 52.9] },
    message: 'Small earthquake',
    guidance: '',
    issuedAt: new Date(issuedAt),
  };
}

describe('InMemoryAlertStore', () => {
  it('returns the newest alerts first, up to the limit', async () => {
    const store = new InMemoryAlertStore();
    await store.save(alert('old', '2026-11-01'));
    await store.save(alert('new', '2026-11-03'));
    await store.save(alert('middle', '2026-11-02'));

    const latest = await store.findLatest(2);

    expect(latest.map((a) => a.id)).toEqual(['new', 'middle']);
  });
});
