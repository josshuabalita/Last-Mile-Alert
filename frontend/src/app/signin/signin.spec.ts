import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Session } from '../core/session';
import { Signin } from './signin';

describe('Signin', () => {
  let http: HttpTestingController;
  let router: Router;
  let fixture: ComponentFixture<Signin>;
  let page: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Signin],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    jest.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(Signin);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  async function enter(selector: string, value: string): Promise<void> {
    const input = page.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('sends a code, then signs in with it', async () => {
    await enter('#signin-contact', 'you@example.com');
    const asked = http.expectOne('http://localhost:3000/sign-in/code');
    expect(asked.request.body).toEqual({ email: 'you@example.com' });
    asked.flush(null);
    fixture.detectChanges();

    await enter('#signin-code', '123456');
    const signedIn = http.expectOne('http://localhost:3000/sign-in');
    expect(signedIn.request.body).toEqual({ email: 'you@example.com', code: '123456' });
    signedIn.flush({ id: 'user-1', email: 'you@example.com' });

    expect(TestBed.inject(Session).userId()).toBe('user-1');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/alerts');
  });

  it('says when no account uses the phone number', async () => {
    await enter('#signin-contact', '+1 403 555 0100');
    const asked = http.expectOne('http://localhost:3000/sign-in/code');
    expect(asked.request.body).toEqual({ phone: '+1 403 555 0100' });
    asked.flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(page.textContent).toContain('No account uses that email or phone number.');
  });

  it('shows why a code was refused', async () => {
    await enter('#signin-contact', 'you@example.com');
    http.expectOne('http://localhost:3000/sign-in/code').flush(null);
    fixture.detectChanges();

    await enter('#signin-code', '000000');
    http
      .expectOne('http://localhost:3000/sign-in')
      .flush(
        { message: 'That code is wrong or has expired' },
        { status: 401, statusText: 'Unauthorized' },
      );
    fixture.detectChanges();

    expect(page.textContent).toContain('That code is wrong or has expired');
    expect(TestBed.inject(Session).isSignedIn()).toBe(false);
  });
});
