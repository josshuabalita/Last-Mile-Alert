import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NonNullableFormBuilder } from '@angular/forms';
import { Api } from './api';
import { errorMessage, isNotFound } from './errors';
import { alertTitle, formatTime, qualityFlag, severityStyle, shortTime } from './format';
import { areaPath, distanceKm } from './geo';
import type { Preference } from './models';
import { createPreferenceForm, fillPreferenceForm, toPreference } from './preference-form';
import { Session } from './session';

describe('qualityFlag', () => {
  it('says the check is pending when there is no report yet', () => {
    expect(qualityFlag({})).toEqual({ label: 'Quality check pending', tone: 'pending' });
  });

  it('lists what is missing', () => {
    const flag = qualityFlag({
      qualityReport: { missing: ['guidance'], confusing: [], usedGemini: true },
    });
    expect(flag).toEqual({ label: 'Missing guidance', tone: 'warn' });
  });

  it('flags confusing wording when nothing is missing', () => {
    const flag = qualityFlag({
      qualityReport: { missing: [], confusing: ['vague time'], usedGemini: false },
    });
    expect(flag).toEqual({ label: 'Unclear wording', tone: 'warn' });
  });

  it('is ok when the report has no problems', () => {
    const flag = qualityFlag({ qualityReport: { missing: [], confusing: [], usedGemini: false } });
    expect(flag.tone).toBe('ok');
  });
});

describe('format helpers', () => {
  it('returns an empty string for a missing or invalid time', () => {
    expect(formatTime(undefined)).toBe('');
    expect(formatTime('not a date')).toBe('');
  });

  it('formats a valid time', () => {
    expect(formatTime('2026-11-30T21:35:07.000Z')).toContain('2026');
  });

  it('falls back to the Unknown style for a severity it does not know', () => {
    expect(severityStyle('Strange' as never)).toBe(severityStyle('Unknown'));
  });
});

describe('areaPath', () => {
  const square = [
    [
      [-113, 49],
      [-112, 49],
      [-112, 50],
      [-113, 50],
      [-113, 49],
    ],
  ];

  it('draws a polygon inside the box', () => {
    const path = areaPath({ type: 'Polygon', coordinates: square }, 300, 160)!;
    expect(path.startsWith('M')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
    const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
    expect(numbers.every((n) => n >= 0 && n <= 300)).toBe(true);
  });

  it('draws every polygon of a multipolygon', () => {
    const path = areaPath({ type: 'MultiPolygon', coordinates: [square, square] }, 300, 160)!;
    expect(path.match(/M/g)).toHaveLength(2);
  });

  it('returns null when there is nothing to draw', () => {
    expect(areaPath({ type: 'Point', coordinates: [-112, 49] }, 300, 160)).toBeNull();
    expect(areaPath(undefined, 300, 160)).toBeNull();
    expect(areaPath({ type: 'Polygon' }, 300, 160)).toBeNull();
  });
});

describe('card text', () => {
  it('names nearby days', () => {
    const now = new Date(2026, 11, 6, 12);
    expect(shortTime(new Date(2026, 11, 6, 13).toISOString(), now)).toContain('Today');
    expect(shortTime(new Date(2026, 11, 7, 1).toISOString(), now)).toContain('Tomorrow');
    expect(shortTime(new Date(2026, 11, 3, 1).toISOString(), now)).toContain('Dec 3');
  });

  it('titles a weather alert from its headline', () => {
    const alert = { hazard: 'weather', type: 'weather' };
    const message = 'special weather statement in effect\nFreezing rain possible.';
    expect(alertTitle({ ...alert, message })).toBe('special weather statement');
    expect(alertTitle({ ...alert, message: 'Freezing rain possible.' })).toBe('weather');
  });
});

describe('distanceKm', () => {
  const square = [
    [
      [-113, 49],
      [-112, 49],
      [-112, 50],
      [-113, 50],
      [-113, 49],
    ],
  ];

  it('is zero inside an area', () => {
    expect(distanceKm([-112.5, 49.5], { type: 'Polygon', coordinates: square })).toBe(0);
  });

  it('measures to the nearest edge of an area', () => {
    const area = { type: 'MultiPolygon', coordinates: [square] };
    expect(distanceKm([-112.5, 51], area)).toBeCloseTo(111.2, 0);
  });

  it('returns null when there is no place', () => {
    expect(distanceKm([0, 0], { type: 'Polygon' })).toBeNull();
    expect(distanceKm([0, 0], { type: 'GeometryCollection', geometries: [] })).toBeNull();
  });
});

describe('errors', () => {
  const failure = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

  it('shows the server message for a 400', () => {
    expect(errorMessage(failure(400, { message: 'phone is not valid' }))).toBe(
      'phone is not valid',
    );
    expect(errorMessage(failure(400, { message: ['a', 'b'] }))).toBe('a. b');
  });

  it('asks to try again for a 500', () => {
    expect(errorMessage(failure(500))).toContain('try again');
  });

  it('explains a network failure', () => {
    expect(errorMessage(failure(0))).toContain('Cannot reach the server');
  });

  it('recognizes a 404', () => {
    expect(isNotFound(failure(404))).toBe(true);
    expect(isNotFound(failure(500))).toBe(false);
    expect(isNotFound(new Error('x'))).toBe(false);
  });
});

describe('Session', () => {
  beforeEach(() => localStorage.clear());

  it('remembers the user ID in localStorage', () => {
    const session = TestBed.inject(Session);
    expect(session.isSignedIn()).toBe(false);
    session.start('u1', { email: 'a@b.ca' });
    expect(session.userId()).toBe('u1');
    expect(localStorage.getItem('lastMile.userId')).toBe('u1');
  });

  it('forgets the user on clear', () => {
    const session = TestBed.inject(Session);
    session.start('u1', {});
    session.clear();
    expect(session.isSignedIn()).toBe(false);
    expect(localStorage.getItem('lastMile.userId')).toBeNull();
  });

  it('reads a saved ID when the app starts', () => {
    localStorage.setItem('lastMile.userId', 'saved');
    expect(TestBed.inject(Session).userId()).toBe('saved');
  });

  it('keeps working when storage is blocked', () => {
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const session = TestBed.inject(Session);
    session.start('u1', {});
    expect(session.userId()).toBe('u1');
    spy.mockRestore();
  });
});

describe('preference form', () => {
  const form = () => createPreferenceForm(TestBed.inject(NonNullableFormBuilder));

  it('sends longitude first, then latitude', () => {
    const f = form();
    f.patchValue({ longitude: -112.83, latitude: 49.69, alertTypes: ['wind'] });
    expect(toPreference(f)).toEqual({
      location: { type: 'Point', coordinates: [-112.83, 49.69] },
      radiusKm: 100,
      minSeverity: 'Moderate',
      alertTypes: ['wind'],
    });
  });

  it('requires a location', () => {
    expect(form().invalid).toBe(true);
  });

  it('keeps the radius between 1 and 2000', () => {
    const f = form();
    f.patchValue({ longitude: 0, latitude: 0 });
    f.controls.radiusKm.setValue(0);
    expect(f.invalid).toBe(true);
    f.controls.radiusKm.setValue(2001);
    expect(f.invalid).toBe(true);
    f.controls.radiusKm.setValue(2000);
    expect(f.valid).toBe(true);
  });

  it('allows at most 20 types', () => {
    const f = form();
    f.patchValue({ longitude: 0, latitude: 0 });
    f.controls.alertTypes.setValue(Array.from({ length: 21 }, (_, i) => `t${i}`));
    expect(f.invalid).toBe(true);
  });

  it('fills the form from a saved preference', () => {
    const f = form();
    const saved: Preference = {
      location: { type: 'Point', coordinates: [-114, 51] },
      radiusKm: 25,
      minSeverity: 'Severe',
      alertTypes: ['fog'],
    };
    fillPreferenceForm(f, saved);
    expect(toPreference(f)).toEqual(saved);
    expect(f.pristine).toBe(true);
  });
});

describe('Api', () => {
  let http: HttpTestingController;
  let api: Api;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(Api);
  });

  afterEach(() => http.verify());

  it('calls each endpoint from the API guide', () => {
    const preference: Preference = {
      location: { type: 'Point', coordinates: [-112.83, 49.69] },
      radiusKm: 100,
      minSeverity: 'Moderate',
      alertTypes: [],
    };
    const calls: [() => unknown, string, string][] = [
      [() => api.alerts(), 'GET', '/alerts'],
      [() => api.alert('a 1'), 'GET', '/alerts/a%201'],
      [() => api.userAlerts('u1'), 'GET', '/users/u1/alerts'],
      [() => api.signUp({ preference }), 'POST', '/users'],
      [() => api.preference('u1'), 'GET', '/users/u1/preference'],
      [() => api.savePreference('u1', preference), 'PUT', '/users/u1/preference'],
      [() => api.deliveries('u1'), 'GET', '/users/u1/deliveries'],
      [() => api.pushPublicKey(), 'GET', '/push/public-key'],
      [() => api.savePushSubscription('u1', {}), 'PUT', '/users/u1/push-subscription'],
    ];
    for (const [call, method, path] of calls) {
      (call() as { subscribe: () => void }).subscribe();
      const req = http.expectOne(`http://localhost:3000${path}`);
      expect(req.request.method).toBe(method);
      req.flush(null);
    }
  });
});
