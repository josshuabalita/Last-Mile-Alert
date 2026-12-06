import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Connection } from '../core/connection';
import { formatTime } from '../core/format';
import type { Alert } from '../core/models';
import { Session } from '../core/session';
import { AlertDetails } from './alert-details';
import { AlertList } from './alert-list';

function makeAlert(overrides: Partial<Alert> = {}): Alert {
  return {
    id: 'a1',
    externalId: 'x1',
    source: 'Environment Canada',
    hazard: 'Wind warning',
    type: 'wind',
    severity: 'Severe',
    area: { type: 'Point', coordinates: [-112, 49] },
    message: 'Wind warning in effect.\nGusts up to 90 km/h.',
    guidance: '',
    issuedAt: '2026-11-30T21:35:07.000Z',
    ...overrides,
  };
}

const checked = { missing: [], confusing: [], usedGemini: true };

describe('AlertList', () => {
  let http: HttpTestingController;

  function setup(online = true) {
    localStorage.clear();
    localStorage.setItem('lastMile.userId', 'u1');
    TestBed.configureTestingModule({
      imports: [AlertList],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Connection, useValue: { online: signal(online) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AlertList);
    fixture.detectChanges();
    http.expectOne('http://localhost:3000/users/u1/preference').flush({
      location: { type: 'Point', coordinates: [-112, 49] },
      radiusKm: 100,
      minSeverity: 'Minor',
      alertTypes: [],
    });
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => http.verify());

  it('starts with the alerts that match the user', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/alerts').flush([
      makeAlert({ qualityReport: checked }),
      makeAlert({
        id: 'a2',
        hazard: 'Snowfall warning',
        severity: 'Moderate',
        qualityReport: { missing: ['guidance'], confusing: [], usedGemini: false },
      }),
      makeAlert({ id: 'a3', hazard: 'Earthquake', severity: 'Minor' }),
    ]);
    fixture.detectChanges();

    const rows = page.querySelectorAll('li');
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('Wind warning');
    expect(rows[0].textContent).toContain('Severe');
    expect(rows[0].textContent).toContain('Quality checked');
    expect(rows[1].textContent).toContain('Missing guidance');
    expect(rows[2].textContent).toContain('Quality check pending');
    expect(rows[0].querySelector('a')!.getAttribute('href')).toBe('/alerts/a1');
  });

  it('puts mandatory and severe alerts first', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush([
        makeAlert({ id: 'minor', hazard: 'Fog', severity: 'Minor' }),
        makeAlert({ id: 'severe', hazard: 'Blizzard', severity: 'Severe' }),
        makeAlert({ id: 'must', hazard: 'Amber', severity: 'Minor', mandatory: true }),
      ]);
    fixture.detectChanges();

    const links = Array.from(page.querySelectorAll('li a'), (a) => a.getAttribute('href'));
    expect(links).toEqual(['/alerts/must', '/alerts/severe', '/alerts/minor']);
  });

  it('shows the magnitude, end time and distance', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/alerts').flush([
      makeAlert({
        hazard: 'Earthquake',
        type: 'earthquake',
        message: 'M 2.3 - near town',
        expiresAt: '2026-12-01T13:35:07.000Z',
        area: { type: 'Point', coordinates: [-112, 50] },
      }),
    ]);
    fixture.detectChanges();

    const row = page.querySelector('li')!.textContent;
    expect(row).toContain('Earthquake M 2.3');
    expect(row).toContain('Ends');
    expect(row).toContain('111 km away');
  });

  it('filters by search words and type', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush([
        makeAlert({ areaName: 'Jasper' }),
        makeAlert({ id: 'a2', type: 'fog', areaName: 'Calgary' }),
      ]);
    fixture.detectChanges();

    const box = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    box.value = 'jasper';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.querySelectorAll('li')).toHaveLength(1);

    const pick = page.querySelector<HTMLSelectElement>('select[aria-label="Alert type"]')!;
    pick.value = 'fog';
    pick.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.textContent).toContain('No alerts match these filters');
  });

  it('filters by level and distance but keeps mandatory alerts', () => {
    const { fixture, page } = setup();
    // The user is at -112, 49.
    const far = { type: 'Point', coordinates: [-112, 55] };
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush([
        makeAlert({ id: 'near', severity: 'Severe' }),
        makeAlert({ id: 'far', severity: 'Severe', area: far }),
        makeAlert({ id: 'minor', severity: 'Minor' }),
        makeAlert({ id: 'must', severity: 'Minor', mandatory: true }),
      ]);
    fixture.detectChanges();
    const choose = (label: string, value: string) => {
      const list = page.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
      list.value = value;
      list.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const shown = () => Array.from(page.querySelectorAll('li'), (li) => li.id);

    choose('Warning level', '3');
    expect(shown()).toEqual(['alert-must', 'alert-near', 'alert-far']);
    choose('Distance from you', '50');
    expect(shown()).toEqual(['alert-must', 'alert-near']);
    expect(page.textContent).toContain('Showing 2 of 4');
  });

  it('shows where each alert is', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush([makeAlert({ areaName: 'Jasper National Park' })]);
    fixture.detectChanges();
    expect(page.querySelector('li')!.textContent).toContain('Jasper National Park');
  });

  it('labels mandatory alerts', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush([makeAlert({ mandatory: true }), makeAlert({ id: 'a2' })]);
    fixture.detectChanges();

    const rows = page.querySelectorAll('li');
    expect(rows[0].textContent).toContain('Mandatory');
    expect(rows[1].textContent).not.toContain('Mandatory');
  });

  it('loads every alert from the All alerts tab', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/alerts').flush([]);
    fixture.detectChanges();

    page.querySelectorAll<HTMLButtonElement>('.tab')[1].click();
    http.expectOne('http://localhost:3000/alerts').flush([makeAlert()]);
    fixture.detectChanges();

    expect(page.querySelectorAll('li')).toHaveLength(1);
    expect(page.querySelectorAll('.tab')[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps the open tab after leaving the list', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/alerts').flush([]);
    page.querySelectorAll<HTMLButtonElement>('.tab')[1].click();
    http.expectOne('http://localhost:3000/alerts').flush([]);
    fixture.destroy();

    const again = TestBed.createComponent(AlertList);
    again.detectChanges();

    http.expectOne('http://localhost:3000/alerts').flush([]);
    http.match('http://localhost:3000/users/u1/preference');
  });

  it('ignores a slow answer from the tab the user left', () => {
    const { fixture, page } = setup();
    const mine = http.expectOne('http://localhost:3000/users/u1/alerts');
    page.querySelectorAll<HTMLButtonElement>('.tab')[1].click();
    http.expectOne('http://localhost:3000/alerts').flush([makeAlert({ hazard: 'All tab alert' })]);
    mine.flush([makeAlert({ hazard: 'Stale alert' })]);
    fixture.detectChanges();

    expect(page.textContent).toContain('All tab alert');
    expect(page.textContent).not.toContain('Stale alert');
  });

  it('explains an empty list', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/alerts').flush([]);
    fixture.detectChanges();
    expect(page.textContent).toContain('No alerts match your preferences');
  });

  it('shows the offline notice', () => {
    const { fixture, page } = setup(false);
    http.expectOne('http://localhost:3000/users/u1/alerts').flush([makeAlert()]);
    fixture.detectChanges();
    expect(page.textContent).toContain('You are offline');
    expect(page.querySelectorAll('li')).toHaveLength(1);
  });

  it('shows when a saved copy was fetched', () => {
    const { fixture, page } = setup(false);
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush([makeAlert()], { headers: { Date: 'Mon, 30 Nov 2026 18:00:00 GMT' } });
    fixture.detectChanges();
    const saved = formatTime('2026-11-30T18:00:00.000Z');
    expect(page.querySelector('.notice')!.textContent).toContain(`Last updated ${saved}`);
  });

  it('says when a tab was never saved for offline use', () => {
    const { fixture, page } = setup(false);
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush(null, { status: 504, statusText: 'Gateway Timeout' });
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')!.textContent).toContain('not saved on this device');
  });

  it('shows a try again message when the backend fails', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')!.textContent).toContain('try again');
  });

  it('asks the user to sign up again when the saved ID is unknown', () => {
    const { fixture } = setup();
    const router = TestBed.inject(Router);
    const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    http
      .expectOne('http://localhost:3000/users/u1/alerts')
      .flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(TestBed.inject(Session).isSignedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/signup'], { queryParams: { expired: 1 } });
  });
});

describe('AlertDetails', () => {
  let http: HttpTestingController;

  function setup() {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AlertDetails],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AlertDetails);
    fixture.componentRef.setInput('id', 'a1');
    fixture.detectChanges();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => http.verify());

  it('shows the message, details and quality report', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/alerts/a1').flush(
      makeAlert({
        expiresAt: '2026-12-01T13:35:07.000Z',
        qualityReport: { missing: [], confusing: ['"tonight" has no time'], usedGemini: true },
      }),
    );
    fixture.detectChanges();

    expect(page.querySelector('h2')!.textContent).toContain('Wind warning');
    expect(page.querySelector('.message')!.textContent).toContain('Gusts up to 90 km/h.');
    expect(page.textContent).toContain('Expires');
    expect(page.textContent).toContain('Checked with Gemini');
    expect(page.textContent).toContain('"tonight" has no time');
  });

  it('marks guidance missing only when the quality report says so', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/alerts/a1')
      .flush(
        makeAlert({ qualityReport: { missing: ['guidance'], confusing: [], usedGemini: false } }),
      );
    fixture.detectChanges();
    expect(page.textContent).toContain('No guidance was found in this alert');
  });

  it('does not call guidance missing when the report did not flag it', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/alerts/a1').flush(makeAlert({ qualityReport: checked }));
    fixture.detectChanges();
    expect(page.textContent).not.toContain('No guidance was found');
    expect(page.textContent).toContain('Any advice is part of the message');
  });

  it('shows the guidance text when there is some', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/alerts/a1')
      .flush(makeAlert({ guidance: 'Stay indoors.', qualityReport: checked }));
    fixture.detectChanges();
    expect(page.textContent).toContain('Stay indoors.');
  });

  it('copes with no quality report and no expiry time', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/alerts/a1').flush(makeAlert());
    fixture.detectChanges();
    expect(page.textContent).toContain('quality check is still running');
    expect(page.textContent).not.toContain('Expires');
  });

  it('maps the area when it is a polygon', () => {
    const { fixture, page } = setup();
    const ring = [
      [-113, 49],
      [-112, 49],
      [-112, 50],
      [-113, 49],
    ];
    http
      .expectOne('http://localhost:3000/alerts/a1')
      .flush(makeAlert({ area: { type: 'Polygon', coordinates: [ring] } }));
    fixture.detectChanges();
    expect(page.querySelector('app-alert-map .leaflet-pane')).not.toBeNull();
  });

  it('uses a saved list when the alert cannot be fetched', () => {
    localStorage.clear();
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/alerts/a1')
      .flush(null, { status: 504, statusText: 'Gateway Timeout' });
    http.expectOne('http://localhost:3000/alerts').flush([makeAlert()]);
    fixture.detectChanges();
    expect(page.querySelector('h2')!.textContent).toContain('Wind warning');
  });

  it('says so when the alert no longer exists', () => {
    const { fixture, page } = setup();
    http
      .expectOne('http://localhost:3000/alerts/a1')
      .flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(page.textContent).toContain('no longer available');
  });
});
