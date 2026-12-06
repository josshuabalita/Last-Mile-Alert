import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import type { Preference } from '../core/models';
import { Session } from '../core/session';
import { Preferences } from './preferences';

const saved: Preference = {
  location: { type: 'Point', coordinates: [-112.83, 49.69] },
  radiusKm: 100,
  minSeverity: 'Moderate',
  alertTypes: ['wind', 'earthquake'],
};

/** The severity buttons are radios inside labels, so find them by their text. */
function radio(page: HTMLElement, label: string): HTMLInputElement {
  const wrapper = Array.from(page.querySelectorAll('label.seg')).find(
    (l) => l.textContent?.trim() === label,
  )!;
  return wrapper.querySelector('input')!;
}

describe('Preferences', () => {
  let http: HttpTestingController;

  function setup() {
    localStorage.clear();
    localStorage.setItem('lastMile.userId', 'u1');
    localStorage.setItem('lastMile.contact', JSON.stringify({ email: 'you@example.com' }));
    TestBed.configureTestingModule({
      imports: [Preferences],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // The service worker only runs in a production build.
        { provide: SwPush, useValue: { isEnabled: false } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Preferences);
    fixture.detectChanges();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => http.verify());

  it('fills the form with the saved preference', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();

    expect(page.querySelector<HTMLInputElement>('#pref-longitude')!.value).toBe('-112.83');
    expect(page.querySelector<HTMLInputElement>('#pref-latitude')!.value).toBe('49.69');
    expect(page.querySelector<HTMLInputElement>('#pref-radius')!.value).toBe('100');
    expect(radio(page, 'Moderate').checked).toBe(true);
    const chosen = Array.from(page.querySelectorAll('.chip-on')).map((c) => c.textContent?.trim());
    expect(chosen).toEqual(['wind', 'earthquake']);
  });

  it('fills the coordinates from a town', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();

    const town = page.querySelector<HTMLSelectElement>('#pref-town')!;
    town.value = 'Jasper';
    town.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(page.querySelector<HTMLInputElement>('#pref-latitude')!.value).toBe('52.8737');
  });

  it('forgets the user on sign out', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    Array.from(page.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Sign out')!
      .click();

    expect(TestBed.inject(Session).isSignedIn()).toBe(false);
  });

  it('deletes the account only after a second click', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const click = (label: string) => {
      Array.from(page.querySelectorAll('button'))
        .find((b) => b.textContent?.trim() === label)!
        .click();
      fixture.detectChanges();
    };

    click('Delete my account');
    http.expectNone('http://localhost:3000/users/u1');
    click('Yes, delete');
    const req = http.expectOne('http://localhost:3000/users/u1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(TestBed.inject(Session).isSignedIn()).toBe(false);
  });

  it('shows the contact details as read only text', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();
    expect(page.textContent).toContain('you@example.com');
    expect(page.textContent).toContain('cannot be changed');
    expect(page.querySelector('#signup-email')).toBeNull();
  });

  it('saves only the preference object with a PUT', async () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();

    const radius = page.querySelector<HTMLInputElement>('#pref-radius')!;
    radius.value = '250';
    radius.dispatchEvent(new Event('input'));
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const req = http.expectOne('http://localhost:3000/users/u1/preference');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ ...saved, radiusKm: 250 });
    req.flush({ ...saved, radiusKm: 250 });
    fixture.detectChanges();
    expect(page.textContent).toContain('Your preferences were saved.');
  });

  it('does not save an invalid radius', async () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();

    const radius = page.querySelector<HTMLInputElement>('#pref-radius')!;
    radius.value = '5000';
    radius.dispatchEvent(new Event('input'));
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    http.expectNone('http://localhost:3000/users/u1/preference');
    expect(page.textContent).toContain('Enter a radius from 1 to 2000 km.');
  });

  it('puts the saved values back on Cancel', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();

    const radius = page.querySelector<HTMLInputElement>('#pref-radius')!;
    radius.value = '5';
    radius.dispatchEvent(new Event('input'));
    const cancel = Array.from(page.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    )!;
    cancel.click();
    fixture.detectChanges();
    expect(radius.value).toBe('100');
  });

  it('asks the user to sign up again when the saved ID is unknown', () => {
    const { fixture } = setup();
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http
      .expectOne('http://localhost:3000/users/u1/preference')
      .flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(TestBed.inject(Session).isSignedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/signup'], { queryParams: { expired: 1 } });
  });

  it('explains that notifications are not available without the service worker', () => {
    const { fixture, page } = setup();
    http.expectOne('http://localhost:3000/users/u1/preference').flush(saved);
    fixture.detectChanges();
    expect(page.textContent).toContain('Notifications are not available here');
  });
});
