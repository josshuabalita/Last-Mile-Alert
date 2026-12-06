import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Session } from '../core/session';
import { Signup } from './signup';

describe('Signup', () => {
  let http: HttpTestingController;
  let router: Router;
  let fixture: ComponentFixture<Signup>;
  let page: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Signup],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    jest.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(Signup);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  function type(selector: string, value: string): void {
    const input = page.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function fillLocation(): void {
    type('#pref-longitude', '-112.83');
    type('#pref-latitude', '49.69');
  }

  function chooseTypes(): void {
    Array.from(page.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Choose types')!
      .click();
    fixture.detectChanges();
  }

  async function submit(): Promise<void> {
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('does not send anything without an email or phone', async () => {
    fillLocation();
    await submit();
    http.expectNone('http://localhost:3000/users');
    expect(page.textContent).toContain('Enter an email, a phone number, or both.');
  });

  it('does not send anything without a location', async () => {
    type('#signup-email', 'you@example.com');
    await submit();
    http.expectNone('http://localhost:3000/users');
    expect(page.textContent).toContain('Enter a longitude');
  });

  it('rejects an email that is not valid', async () => {
    fillLocation();
    type('#signup-email', 'not-an-email');
    await submit();
    http.expectNone('http://localhost:3000/users');
    expect(page.textContent).toContain('Enter a valid email address.');
  });

  it('signs up, saves the user ID and opens the alert list', async () => {
    type('#signup-email', 'you@example.com');
    type('#signup-phone', '+1 403 555 0100');
    fillLocation();
    type('#pref-radius', '50');
    Array.from(page.querySelectorAll('label.seg'))
      .find((label) => label.textContent?.trim() === 'Severe')!
      .querySelector('input')!
      .click();
    chooseTypes();
    page.querySelectorAll<HTMLButtonElement>('.chip')[0].click(); // wind
    fixture.detectChanges();
    await submit();

    const req = http.expectOne('http://localhost:3000/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'you@example.com',
      phone: '+1 403 555 0100',
      preference: {
        location: { type: 'Point', coordinates: [-112.83, 49.69] },
        radiusKm: 50,
        minSeverity: 'Severe',
        alertTypes: ['wind'],
      },
    });
    req.flush({ id: 'user-1' });

    expect(TestBed.inject(Session).userId()).toBe('user-1');
    expect(localStorage.getItem('lastMile.userId')).toBe('user-1');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/alerts');
  });

  it('leaves out the email when only a phone is given', async () => {
    type('#signup-phone', '+1 403 555 0100');
    fillLocation();
    await submit();
    const req = http.expectOne('http://localhost:3000/users');
    expect(req.request.body).not.toHaveProperty('email');
    expect(req.request.body.phone).toBe('+1 403 555 0100');
    req.flush({ id: 'u2' });
  });

  it('shows the server message and stays signed out after a 400', async () => {
    type('#signup-email', 'you@example.com');
    fillLocation();
    await submit();
    http
      .expectOne('http://localhost:3000/users')
      .flush({ message: 'email is not valid' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(page.textContent).toContain('email is not valid');
    expect(TestBed.inject(Session).isSignedIn()).toBe(false);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('offers to sign in when the email is already used', async () => {
    type('#signup-email', 'you@example.com');
    fillLocation();
    await submit();
    http
      .expectOne('http://localhost:3000/users')
      .flush(
        { message: 'An account already uses that email or phone number' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(page.textContent).toContain('An account already uses');
    expect(page.textContent).toContain('Sign in instead');
  });

  it('picks a radius preset and sums up the choice', () => {
    Array.from(page.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === '250 km')!
      .click();
    fixture.detectChanges();

    expect(page.querySelector<HTMLInputElement>('#pref-radius')!.value).toBe('250');
    expect(page.textContent).toContain('Moderate and above, all types, within 250 km');
  });

  it('lets the user add a type of their own', () => {
    chooseTypes();
    type('input[aria-label="Add another alert type"]', ' Tsunami ');
    page.querySelectorAll<HTMLButtonElement>('button.btn-secondary')[1].click();
    fixture.detectChanges();
    const chips = Array.from(page.querySelectorAll('.chip-on')).map((c) => c.textContent?.trim());
    expect(chips).toEqual(['tsunami']);
  });
});
