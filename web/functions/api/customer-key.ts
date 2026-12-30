// The Cloudflare Pages version of web/api/customer-key.ts (which says why it
// exists), served at the same /api/customer-key. Both use the same rules for
// what a key is and what cookie it goes back in.

import { keyFrom, renewedCookie } from '../../api/customer-key';

export const onRequest = ({ request }: { request: Request }): Response => {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  const key = keyFrom(request.headers.get('cookie') ?? '');
  if (request.method === 'POST' && key)
    headers.set('Set-Cookie', renewedCookie(key, new URL(request.url).hostname));
  return new Response(null, { status: 204, headers });
};
