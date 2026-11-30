import type { Alert } from '../../../src/alerts/alert';
import { QualityChecker } from '../../../src/quality/quality-checker.service';

// Example wording based on the 2024 Jasper alert problem in our proposal.
const complete: Alert = {
  id: '1',
  externalId: 'abc',
  source: 'Test',
  hazard: 'Wildfire',
  type: 'wildfire',
  severity: 'Extreme',
  area: { type: 'Point', coordinates: [-118.08, 52.87] },
  message: 'The fire will reach the town in 5 hours.',
  guidance: 'Evacuate now.',
  issuedAt: new Date('2026-11-30T12:00:00Z'),
};

function checker(findUnclear: () => Promise<string[] | undefined>) {
  return new QualityChecker({ findUnclear });
}

const clear = checker(() => Promise.resolve([]));

describe('QualityChecker', () => {
  it('finds nothing missing in a complete alert', async () => {
    await expect(clear.check(complete)).resolves.toEqual({
      missing: [],
      confusing: [],
      usedGemini: true,
    });
  });

  it.each<[string, Partial<Alert>]>([
    ['source', { source: '' }],
    ['hazard', { hazard: '' }],
    ['location', { area: { type: 'Polygon', coordinates: [] } }],
    ['location', { area: { type: 'GeometryCollection', geometries: [] } }],
    ['guidance', { guidance: '' }],
    ['time', { issuedAt: new Date('unknown') }],
  ])('flags a missing %s', async (element, change) => {
    const report = await clear.check({ ...complete, ...change });

    expect(report.missing).toEqual([element]);
  });

  it('includes the wording problems from Gemini', async () => {
    const problem = 'Unclear whether 5 hours is the deadline to leave';

    const report = await checker(() => Promise.resolve([problem])).check(
      complete,
    );

    expect(report.confusing).toEqual([problem]);
  });

  it('uses the rules only when Gemini fails', async () => {
    const failing = checker(() => Promise.reject(new Error('timed out')));

    await expect(failing.check({ ...complete, guidance: '' })).resolves.toEqual(
      {
        missing: ['guidance'],
        confusing: [],
        usedGemini: false,
      },
    );
  });

  it('uses the rules only when Gemini is not set up', async () => {
    const report = await checker(() => Promise.resolve(undefined)).check(
      complete,
    );

    expect(report.usedGemini).toBe(false);
  });
});
