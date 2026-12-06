import { SignInCodes } from '../../../src/sign-in/sign-in-codes';

describe('SignInCodes', () => {
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

  it('accepts a code once', () => {
    const codes = new SignInCodes();
    const code = codes.create('a', 0)!;

    expect(code).toMatch(/^\d{6}$/);
    expect(codes.use('a', code, 1000)).toBe(true);
    expect(codes.use('a', code, 1000)).toBe(false);
  });

  it('expires after 10 minutes', () => {
    const codes = new SignInCodes();
    const code = codes.create('a', 0)!;

    expect(codes.use('a', code, 11 * 60_000)).toBe(false);
  });

  it('stops after 5 wrong tries', () => {
    const codes = new SignInCodes();
    const code = codes.create('a', 0)!;
    for (let i = 0; i < 5; i++) codes.use('a', wrong(code), 0);

    expect(codes.use('a', code, 0)).toBe(false);
  });

  it('waits a minute before another code', () => {
    const codes = new SignInCodes();
    codes.create('a', 0);

    expect(codes.create('a', 30_000)).toBeUndefined();
    expect(codes.create('a', 61_000)).toBeDefined();
  });
});
