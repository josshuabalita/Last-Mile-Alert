import { BadRequestException } from '@nestjs/common';
import type { Contact, MinSeverity, Preference } from './user';

const SEVERITIES: MinSeverity[] = ['Minor', 'Moderate', 'Severe', 'Extreme'];
const MAX_RADIUS_KM = 2000;
const MAX_TYPES = 20;

/** Checks preference data sent to the API. */
export function parsePreference(input: unknown): Preference {
  const { location, radiusKm, minSeverity, alertTypes } = asObject(input);
  const { type, coordinates } = asObject(location);

  check(
    type === 'Point' &&
      Array.isArray(coordinates) &&
      coordinates.length === 2 &&
      isBetween(coordinates[0], -180, 180) &&
      isBetween(coordinates[1], -90, 90),
    'location must be a GeoJSON Point: [longitude, latitude]',
  );
  check(
    isBetween(radiusKm, 1, MAX_RADIUS_KM),
    `radiusKm must be from 1 to ${MAX_RADIUS_KM}`,
  );
  check(
    SEVERITIES.includes(minSeverity as MinSeverity),
    `minSeverity must be one of ${SEVERITIES.join(', ')}`,
  );
  check(
    Array.isArray(alertTypes) &&
      alertTypes.length <= MAX_TYPES &&
      alertTypes.every((t) => typeof t === 'string' && t.trim()),
    'alertTypes must be a list of names',
  );

  return {
    location: { type: 'Point', coordinates: coordinates as number[] },
    radiusKm: radiusKm as number,
    minSeverity: minSeverity as MinSeverity,
    alertTypes: (alertTypes as string[]).map((t) => t.trim().toLowerCase()),
  };
}

/** At least one way to reach the user is needed. */
export function parseContact(input: unknown): Contact {
  const { email, phone, pushSubscription } = asObject(input);
  const contact: Contact = {};

  if (email !== undefined) {
    check(
      typeof email === 'string' &&
        email.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      'email is not valid',
    );
    contact.email = email as string;
  }
  if (phone !== undefined) {
    check(
      typeof phone === 'string' && /^\+?[0-9 ()-]{7,20}$/.test(phone),
      'phone is not valid',
    );
    contact.phone = phone as string;
  }
  if (pushSubscription !== undefined) {
    const { endpoint } = asObject(pushSubscription);
    check(
      typeof endpoint === 'string' && endpoint.startsWith('https://'),
      'pushSubscription needs an https endpoint',
    );
    contact.pushSubscription = pushSubscription as Contact['pushSubscription'];
  }

  check(
    Object.keys(contact).length > 0,
    'Provide an email, phone or pushSubscription',
  );
  return contact;
}

function check(valid: boolean, message: string): void {
  if (!valid) throw new BadRequestException(message);
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function isBetween(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && value >= min && value <= max;
}
