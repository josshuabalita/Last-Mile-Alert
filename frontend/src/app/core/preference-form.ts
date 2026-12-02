import { NonNullableFormBuilder, Validators } from '@angular/forms';
import type { MinSeverity, Preference } from './models';

/** The API accepts these limits (see the API guide). */
export const MIN_RADIUS_KM = 1;
export const MAX_RADIUS_KM = 2000;
export const MAX_TYPES = 20;

/** Types the backend is known to produce. Other types can appear later. */
export const COMMON_TYPES = [
  'wind',
  'earthquake',
  'flood',
  'snowfall',
  'rainfall',
  'fog',
  'weather',
];

/** The form used by both sign up and preferences. */
export function createPreferenceForm(fb: NonNullableFormBuilder) {
  return fb.group({
    longitude: fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-180),
      Validators.max(180),
    ]),
    latitude: fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-90),
      Validators.max(90),
    ]),
    radiusKm: fb.control<number | null>(100, [
      Validators.required,
      Validators.min(MIN_RADIUS_KM),
      Validators.max(MAX_RADIUS_KM),
    ]),
    minSeverity: fb.control<MinSeverity>('Moderate'),
    alertTypes: fb.control<string[]>([], [Validators.maxLength(MAX_TYPES)]),
  });
}

export type PreferenceForm = ReturnType<typeof createPreferenceForm>;

/** Builds the API body. Call only when the form is valid. */
export function toPreference(form: PreferenceForm): Preference {
  const value = form.getRawValue();
  return {
    // Coordinates are longitude first, then latitude.
    location: { type: 'Point', coordinates: [value.longitude ?? 0, value.latitude ?? 0] },
    radiusKm: value.radiusKm ?? 0,
    minSeverity: value.minSeverity,
    alertTypes: value.alertTypes,
  };
}

export function fillPreferenceForm(form: PreferenceForm, preference: Preference): void {
  form.setValue({
    longitude: preference.location.coordinates[0],
    latitude: preference.location.coordinates[1],
    radiusKm: preference.radiusKm,
    minSeverity: preference.minSeverity,
    alertTypes: preference.alertTypes,
  });
  form.markAsPristine();
}