import { setTimeout as delay } from 'node:timers/promises';
import { ResilientAdapter } from '../../../src/sources/resilient.adapter';
import type { RawAlert } from '../../../src/sources/source-adapter';

const offline = new Error('offline');

describe('ResilientAdapter', () => {
  let adapter: ResilientAdapter;
  const fetch = jest.fn<Promise<RawAlert[]>, []>();

  beforeEach(() => {
    fetch.mockReset();
    adapter = new ResilientAdapter(
      { name: 'Test', fetch },
      { retryDelayMs: 0, resetAfterMs: 50 },
    );
  });

  afterEach(() => adapter.shutdown());

  async function failThreeTimes() {
    fetch.mockRejectedValue(offline);
    for (let i = 0; i < 3; i++) {
      await expect(adapter.fetch()).rejects.toThrow('offline');
    }
  }

  it('calls the source once when it works', async () => {
    fetch.mockResolvedValue([]);

    await expect(adapter.fetch()).resolves.toEqual([]);

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries until the source works', async () => {
    fetch
      .mockRejectedValueOnce(offline)
      .mockRejectedValueOnce(offline)
      .mockResolvedValue([]);

    await expect(adapter.fetch()).resolves.toEqual([]);

    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('gives up after three attempts', async () => {
    fetch.mockRejectedValue(offline);

    await expect(adapter.fetch()).rejects.toThrow('offline');

    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('stops calling the source once the circuit opens', async () => {
    await failThreeTimes();
    fetch.mockClear();

    await expect(adapter.fetch()).rejects.toThrow('Breaker is open');

    expect(fetch).not.toHaveBeenCalled();
  });

  it('tries the source again after the reset time', async () => {
    await failThreeTimes();
    fetch.mockResolvedValue([]);
    await delay(80);

    await expect(adapter.fetch()).resolves.toEqual([]);
  });
});
