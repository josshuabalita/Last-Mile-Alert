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
    await store.addIfNew(alert('old', '2026-11-01'));
    await store.addIfNew(alert('new', '2026-11-03'));
    await store.addIfNew(alert('middle', '2026-11-02'));

    const latest = await store.findLatest(2);

    expect(latest.map((a) => a.id)).toEqual(['new', 'middle']);
  });

  it('ignores an alert already seen from another feed', async () => {
    const store = new InMemoryAlertStore();
    const first = alert('shared', '2026-11-01');

    await expect(store.addIfNew(first)).resolves.toBe(true);
    await expect(
      store.addIfNew({ ...first, id: 'copy', source: 'Other' }),
    ).resolves.toBe(false);
  });

  it('removes ended alerts and keeps them out', async () => {
    const store = new InMemoryAlertStore();
    await store.addIfNew(alert('ended', '2026-11-01'));

    await store.remove(['ended', 'never-seen']);

    await expect(store.findLatest(10)).resolves.toEqual([]);
    await expect(
      store.addIfNew(alert('never-seen', '2026-11-01')),
    ).resolves.toBe(false);
  });

  it('does not bring back a removed alert on update', async () => {
    const store = new InMemoryAlertStore();
    const old = alert('old', '2026-11-01');
    await store.addIfNew(old);
    await store.remove(['old']);

    await store.update(old);

    await expect(store.findById(old.id)).resolves.toBeUndefined();
  });

  it('finds older versions, even after removal', async () => {
    const store = new InMemoryAlertStore();
    await store.addIfNew(alert('old', '2026-11-01'));
    await store.addIfNew(alert('new', '2026-11-02'));
    await store.remove(['old']);

    const found = await store.findByExternalIds(['old', 'new']);

    expect(found.map((a) => a.externalId)).toEqual(['new', 'old']);
  });

  it('hides expired alerts', async () => {
    const store = new InMemoryAlertStore();
    await store.addIfNew({
      ...alert('past', '2026-11-01'),
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(store.findLatest(10)).resolves.toEqual([]);
  });
});
