import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { errorMessage, isNotFound } from '../core/errors';
import type { Contact } from '../core/models';
import { Session } from '../core/session';

@Component({
  selector: 'app-signin',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './signin.html',
})
export class Signin {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly contactInput = this.fb.control('', [Validators.required]);
  protected readonly codeInput = this.fb.control('', [Validators.pattern(/^\d{6}$/)]);

  /** Set once a code was sent. */
  protected readonly contact = signal<Contact | null>(null);
  protected readonly busy = signal(false);
  protected readonly resent = signal(false);
  protected readonly error = signal('');

  protected sendCode(): void {
    const value = this.contactInput.value.trim();
    if (!value) {
      this.error.set('Enter your email or phone number.');
      return;
    }
    this.request(value.includes('@') ? { email: value } : { phone: value }, false);
  }

  protected resend(): void {
    const contact = this.contact();
    if (contact) this.request(contact, true);
  }

  protected signIn(): void {
    const contact = this.contact();
    const code = this.codeInput.value.trim();
    if (!contact || this.busy()) return;
    if (!code || this.codeInput.invalid) {
      this.error.set('Enter the 6 digit code.');
      return;
    }

    this.start();
    this.api.signIn(contact, code).subscribe({
      next: ({ id, email, phone }) => {
        this.session.start(id, { email, phone });
        this.router.navigateByUrl('/alerts');
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  protected startOver(): void {
    this.contact.set(null);
    this.codeInput.reset();
    this.resent.set(false);
    this.error.set('');
  }

  private request(contact: Contact, again: boolean): void {
    if (this.busy()) return;
    this.start();
    this.api.requestCode(contact).subscribe({
      next: () => {
        this.contact.set(contact);
        this.resent.set(again);
        this.busy.set(false);
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  private start(): void {
    this.busy.set(true);
    this.resent.set(false);
    this.error.set('');
  }

  private fail(err: unknown): void {
    this.error.set(
      isNotFound(err) ? 'No account uses that email or phone number.' : errorMessage(err),
    );
    this.busy.set(false);
  }
}
