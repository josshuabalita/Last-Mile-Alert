import { NonNullableFormBuilder, Validators } from '@angular/forms';
import type { MinSeverity, Preference } from './models';

export const MIN_RADIUS_KM = 1;
export const MAX_RADIUS_KM = 2000;
export const MAX_TYPES = 20;

/** Longitude and latitude of some Alberta towns. */
export const TOWNS: { name: string; at: [number, number] }[] = [
  { name: 'Banff', at: [-115.5708, 51.1784] },
  { name: 'Calgary', at: [-114.0719, 51.0447] },
  { name: 'Canmore', at: [-115.359, 51.0884] },
  { name: 'Edmonton', at: [-113.4938, 53.5461] },
  { name: 'Fort McMurray', at: [-111.379, 56.7264] },
  { name: 'Grande Prairie', at: [-118.7947, 55.1707] },
  { name: 'High River', at: [-113.8744, 50.5808] },
  { name: 'Hinton', at: [-117.5857, 53.4114] },
  { name: 'Jasper', at: [-118.0814, 52.8737] },
  { name: 'Lethbridge', at: [-112.8418, 49.6956] },
  { name: 'Medicine Hat', at: [-110.6764, 50.0405] },
  { name: 'Peace River', at: [-117.2892, 56.2333] },
  { name: 'Red Deer', at: [-113.8116, 52.2681] },
  { name: 'Slave Lake', at: [-114.769, 55.2853] },
];

export const COMMON_TYPES = [
  'wind',
  'earthquake',
  'rainfall',
  'snowfall',
  'blizzard',
  'winterstorm',
  'freezerain',
  'snowsquall',
  'thunderstorm',
  'tornado',
  'flood',
  'flashflood',
  'wildfire',
  'airquality',
  'coldwave',
  'heatwave',
  'heathumidity',
  'tsunami',
  'fog',
  'weather',
];

/** Readable names for the codes that run words together. */
export const TYPE_LABELS: Record<string, string> = {
  winterstorm: 'winter storm',
  freezerain: 'freezing rain',
  snowsquall: 'snow squall',
  flashflood: 'flash flood',
  airquality: 'air quality',
  coldwave: 'cold wave',
  heatwave: 'heat wave',
  heathumidity: 'heat and humidity',
};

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

export function toPreference(form: PreferenceForm): Preference {
  const value = form.getRawValue();
  return {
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
