import { describe, it, expect, vi } from 'vitest';
import app from '../app';
import { serve } from './testRequest';
import { prisma } from '../utils/prisma';
import { REFRESH_RACE_WINDOW_MS } from '../services/auth.service';

vi.mock('../services/email.service');

const api = await serve(app);

const PASSWORD = 'Password123!';
const ROUNDS = 20;

const cookieOf = (res: { headers: Record<string, unknown> }) => {
  const cookies = res.headers['set-cookie'] as string[] | string;
  return (Array.isArray(cookies) ? cookies[0] : cookies).split(';')[0];
};

async function loginFresh(email: string) {
  const bcrypt = await import('bcrypt');
  const user = await prisma.user.create({
    data: {
      name: 'Racer',
      email,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      isVerified: true,
    },
  });
  const res = await api.post('/auth/login').send({ email, password: PASSWORD });
  return { cookie: cookieOf(res), userId: user.id };
}

const refresh = (cookie: string) =>
  api.post('/auth/refresh').set('Cookie', cookie);

const tokens = (userId: string) =>
  prisma.refreshToken.count({ where: { userId } });

// Two tabs refreshing at the same moment, or a page left before the answer
// arrived, present the same cookie twice. Neither may log the user out.
describe('POST /auth/refresh: two simultaneous requests with one cookie', () => {
  it(`both get a cookie that works (x${ROUNDS})`, async () => {
    for (let i = 0; i < ROUNDS; i++) {
      const { cookie } = await loginFresh(`race-${i}@example.com`);

      const results = await Promise.all([refresh(cookie), refresh(cookie)]);
      const label = `round ${i}: ${results.map((r) => r.status).join('+')}`;
      expect(
        results.map((r) => r.status),
        label,
      ).toEqual([200, 200]);

      // Whichever answer the browser kept, the session goes on.
      const [a, b] = results.map(cookieOf);
      expect(a, label).not.toBe(b);
      expect((await refresh(a)).status, label).toBe(200);
      expect((await refresh(b)).status, label).toBe(200);
    }
  });
});

describe('replaying a rotated cookie', () => {
  it('inside the window gets a new cookie: the first answer was lost', async () => {
    const { cookie } = await loginFresh('in-window@example.com');
    const lost = await refresh(cookie);
    expect(lost.status).toBe(200);

    vi.setSystemTime(Date.now() + REFRESH_RACE_WINDOW_MS - 1000);
    const replay = await refresh(cookie);

    expect(replay.status).toBe(200);
    expect(replay.body.data.accessToken).toBeTruthy();
    expect((await refresh(cookieOf(replay))).status).toBe(200);
  });

  it('does not extend the window by replaying', async () => {
    const { cookie, userId } = await loginFresh('extend@example.com');
    await refresh(cookie);
    vi.setSystemTime(Date.now() + REFRESH_RACE_WINDOW_MS - 1000);
    expect((await refresh(cookie)).status).toBe(200);

    vi.setSystemTime(Date.now() + 2000);
    // Not honoured. The replay a moment ago counts as recent activity, so it is
    // refused without revoking.
    const late = await refresh(cookie);
    expect(late.status).toBe(401);
    expect(late.body.code).toBe('REFRESH_RACE');

    vi.setSystemTime(Date.now() + REFRESH_RACE_WINDOW_MS);
    expect((await refresh(cookie)).body.message).toContain(
      'Session invalidated',
    );
    expect(await tokens(userId)).toBe(0);
  });

  it('only honours the token just replaced, not an older one', async () => {
    const { cookie: oldest } = await loginFresh('older@example.com');
    const second = cookieOf(await refresh(oldest));
    const third = cookieOf(await refresh(second));

    const replay = await refresh(oldest);
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe('REFRESH_RACE');
    expect((await refresh(third)).status).toBe(200);
  });

  it('outside the window revokes every session (reuse detection)', async () => {
    const { cookie, userId } = await loginFresh('out-window@example.com');
    expect((await refresh(cookie)).status).toBe(200);

    vi.setSystemTime(Date.now() + REFRESH_RACE_WINDOW_MS + 1000);
    const replay = await refresh(cookie);

    expect(replay.status).toBe(401);
    expect(replay.body.message).toContain('Session invalidated');
    expect(await tokens(userId)).toBe(0);
  });

  it('gets nothing after a logout, whichever cookie logged out', async () => {
    const { cookie, userId } = await loginFresh('logout@example.com');
    await refresh(cookie);
    const kept = cookieOf(await refresh(cookie));
    expect(await tokens(userId)).toBe(2);

    await api.post('/auth/logout').set('Cookie', kept);
    expect(await tokens(userId)).toBe(0);
    expect((await refresh(cookie)).status).toBe(401);
  });

  it('is one session in the list, and the unused token goes at the next refresh', async () => {
    const { cookie, userId } = await loginFresh('tidy@example.com');
    await refresh(cookie);
    const replay = await refresh(cookie);
    const list = await api
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${replay.body.data.accessToken}`);
    expect(list.body.data.sessions).toHaveLength(1);

    vi.setSystemTime(Date.now() + REFRESH_RACE_WINDOW_MS + 1000);
    expect((await refresh(cookieOf(replay))).status).toBe(200);
    expect(await tokens(userId)).toBe(1);
  });
});
