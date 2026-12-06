import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { errorMessage } from '../core/errors';
import type { SignUpBody } from '../core/models';
import { createPreferenceForm, toPreference } from '../core/preference-form';
import { Session } from '../core/session';
import { PreferenceFields } from '../preferences/preference-fields';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

function needsContact(group: AbstractControl): ValidationErrors | null {
  const { email, phone } = group.value as { email: string; phone: string };
  return email.trim() || phone.trim() ? null : { contact: true };
}

@Component({
  selector: 'app-signup',
  imports: [ReactiveFormsModule, RouterLink, PreferenceFields],
  templateUrl: './signup.html',
})
export class Signup {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly expired = inject(ActivatedRoute).snapshot.queryParamMap.has('expired');
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal('');
  protected readonly taken = signal(false);

  protected readonly form = this.fb.group(
    {
      email: this.fb.control('', [Validators.maxLength(254), Validators.pattern(EMAIL)]),
      phone: this.fb.control('', [Validators.pattern(PHONE)]),
      preference: createPreferenceForm(this.fb),
    },
    { validators: [needsContact] },
  );

  protected showContactError(): boolean {
    return this.submitted() && this.form.hasError('contact');
  }

  protected submit(): void {
    this.submitted.set(true);
    this.error.set('');
    this.taken.set(false);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.submitting()) return;

    const email = this.form.controls.email.value.trim();
    const phone = this.form.controls.phone.value.trim();
    const body: SignUpBody = {
      ...(email && { email }),
      ...(phone && { phone }),
      preference: toPreference(this.form.controls.preference),
    };

    this.submitting.set(true);
    this.api.signUp(body).subscribe({
      next: ({ id }) => {
        this.session.start(id, { email: email || undefined, phone: phone || undefined });
        this.router.navigateByUrl('/alerts');
      },
      error: (err: unknown) => {
        this.error.set(errorMessage(err));
        this.taken.set(err instanceof HttpErrorResponse && err.status === 409);
        this.submitting.set(false);
      },
    });
  }
}
