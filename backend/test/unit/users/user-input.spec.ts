import { parseContact, parsePreference } from '../../../src/users/user-input';

const valid = {
  location: { type: 'Point', coordinates: [-112.83, 49.69] },
  radiusKm: 100,
  minSeverity: 'Moderate',
  alertTypes: [' Earthquake '],
};

describe('parsePreference', () => {
  it('accepts valid preferences and tidies the types', () => {
    expect(parsePreference(valid).alertTypes).toEqual(['earthquake']);
  });

  it.each([
    { location: undefined },
    { location: { type: 'Point', coordinates: [200, 0] } },
    { location: { type: 'Point', coordinates: [0] } },
    { radiusKm: 0 },
    { radiusKm: '100' },
    { minSeverity: 'Huge' },
    { alertTypes: 'earthquake' },
    { alertTypes: [''] },
  ])('rejects %o', (change) => {
    expect(() => parsePreference({ ...valid, ...change })).toThrow();
  });

  it('rejects an empty body', () => {
    expect(() => parsePreference(undefined)).toThrow();
  });
});

describe('parseContact', () => {
  it.each([
    { email: 'user@example.com' },
    { phone: '+1 403 555 0100' },
    { pushSubscription: { endpoint: 'https://push.example.com/abc' } },
  ])('accepts %o', (contact) => {
    expect(parseContact(contact)).toEqual(contact);
  });

  it.each([
    {},
    { email: 'not-an-email' },
    { phone: 'call me' },
    { pushSubscription: { endpoint: 'http://insecure.example.com' } },
  ])('rejects %o', (contact) => {
    expect(() => parseContact(contact)).toThrow();
  });
});
