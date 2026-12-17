import { allowedOrigin, directLocal } from './access';
describe('Local API boundary', () => {
  it('allows the development client and rejects unapproved origins', () => {
    expect(allowedOrigin('http://localhost:5173')).toBe(true);
    expect(allowedOrigin('https://untrusted.invalid')).toBe(false);
    expect(allowedOrigin('null')).toBe(false);
  });
  it('requires a loopback peer and local host', () => {
    expect(directLocal('::1', { host: 'localhost:5000' })).toBe(true);
    expect(directLocal('192.0.2.1', { host: 'localhost:5000' })).toBe(false);
    expect(directLocal('127.0.0.1', { host: 'example.invalid' })).toBe(false);
  });
  it('treats forwarded connections as remote', () => {
    expect(directLocal('127.0.0.1', { host: 'localhost', 'x-forwarded-for': '127.0.0.1' })).toBe(false);
  });
});
