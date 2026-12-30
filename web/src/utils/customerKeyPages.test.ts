import { describe, it, expect } from 'vitest';
import { onRequest } from '../../functions/api/customer-key';
import { renewedCookie } from '../../api/customer-key';

const KEY = 'k'.repeat(43);

// A stand-in for Request: browsers' own forbids setting a Cookie header.
const call = (method: string, cookie?: string) =>
  onRequest({
    request: {
      method,
      url: 'https://bebooked.gr/api/customer-key',
      headers: { get: (name: string) => (name === 'cookie' ? (cookie ?? null) : null) },
    } as unknown as Request,
  });

describe('the customer key function on Cloudflare Pages', () => {
  it('renews the same cookie the Vercel function does', () => {
    const res = call('POST', `lang=el; customerKey=${KEY}`);
    expect(res.status).toBe(204);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Set-Cookie')).toBe(renewedCookie(KEY, 'bebooked.gr'));
  });

  it('sets nothing on GET, without a key, or with a malformed one', () => {
    for (const res of [
      call('GET', `customerKey=${KEY}`),
      call('POST'),
      call('POST', 'customerKey=nonsense'),
    ]) {
      expect(res.status).toBe(204);
      expect(res.headers.get('Set-Cookie')).toBeNull();
    }
  });
});
