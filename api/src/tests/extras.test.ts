import { describe, it, expect, vi } from 'vitest';
import app from '../app';
import { serve } from './testRequest';
import { prisma } from '../utils/prisma';
import {
  addService,
  addWeeklySchedule,
  authHeader,
  createTenant,
  type Tenant,
} from './helpers';

const api = await serve(app);

vi.mock('../services/email.service');

// A service of 0 minutes is an extra: done alongside another one, it adds its
// price but no time, and can never be a booking on its own (that booking would
// be empty, so nothing would stop a second one at the same time).
// Hours 09:00–13:00 Athens; "Cut" is 30 min and 20.00.
const TEN = '2026-12-08T10:00:00+02:00';

async function shop() {
  const t = await createTenant('Extras');
  await addWeeklySchedule(t);
  const mask = await addService(t, 0, 'Mask');
  return { t, cut: t.service, mask };
}

const book = (t: Tenant, serviceIds: string[], phone = '+306900001000') =>
  api.post(`/public/${t.shop.slug}/book`).send({
    name: 'Nikos',
    phone,
    email: 'nikos@example.com',
    staffId: t.staff.id,
    startTime: TEN,
    serviceIds,
  });

const length = (b: { startTime: string | Date; endTime: string | Date }) =>
  (new Date(b.endTime).getTime() - new Date(b.startTime).getTime()) / 60_000;

describe('extras: services of 0 minutes', () => {
  it('can be created, and a negative duration still cannot', async () => {
    const { t } = await shop();
    const create = (duration: number) =>
      api
        .post(`/api/shops/${t.shop.id}/services`)
        .set(authHeader(t.token))
        .send({ name: 'Wax', duration, price: 800 });
    expect((await create(0)).status).toBe(201);
    expect((await create(-1)).status).toBe(400);
  });

  it('adds its price but no time, and never becomes the primary service', async () => {
    const { t, cut, mask } = await shop();
    // Picked first, still stored after the service that takes time.
    const res = await book(t, [mask.id, cut.id]);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(length(res.body.data)).toBe(30);
    expect(res.body.data.servicePrice).toBe(2000 + mask.price);
    const saved = await prisma.booking.findUniqueOrThrow({
      where: { id: res.body.data.id },
      include: { services: { orderBy: { position: 'asc' } } },
    });
    expect(saved.serviceId).toBe(cut.id);
    expect(saved.services.map((s) => [s.name, s.duration])).toEqual([
      ['Cut', 30],
      ['Mask', 0],
    ]);
    // The time is taken for the next customer.
    expect((await book(t, [cut.id], '+306900001001')).status).toBe(409);
  });

  it('cannot be booked alone, by a customer or by the shop', async () => {
    const { t, mask } = await shop();
    expect((await book(t, [mask.id])).status).toBe(400);
    const own = await api
      .post(`/api/shops/${t.shop.id}/bookings`)
      .set(authHeader(t.token))
      .send({
        name: 'Nikos',
        phone: '+306900001000',
        staffId: t.staff.id,
        startTime: TEN,
        serviceId: mask.id,
      });
    expect(own.status).toBe(400);
    expect(await prisma.booking.count({ where: { shopId: t.shop.id } })).toBe(
      0,
    );
  });

  it('has no times of its own, and leaves those of the other service alone', async () => {
    const { t, cut, mask } = await shop();
    const slots = (ids: string[]) =>
      api.get(`/public/${t.shop.slug}/slots`).query({
        date: '2026-12-08',
        staffId: t.staff.id,
        serviceId: ids[0],
        serviceIds: ids.join(','),
      });
    expect((await slots([mask.id])).status).toBe(400);
    const both = await slots([cut.id, mask.id]);
    const alone = await slots([cut.id]);
    expect(both.status).toBe(200);
    expect(both.body.data.slots.length).toBeGreaterThan(0);
    expect(both.body.data).toEqual(alone.body.data);
  });

  it('a booking cannot be changed to an extra, and keeps its length if its service becomes one', async () => {
    const { t, cut, mask } = await shop();
    const id = (await book(t, [cut.id])).body.data.id;
    const patch = (body: object) =>
      api
        .patch(`/api/shops/${t.shop.id}/bookings/${id}`)
        .set(authHeader(t.token))
        .send(body);
    expect((await patch({ serviceId: mask.id })).status).toBe(400);

    await prisma.service.update({
      where: { id: cut.id },
      data: { duration: 0 },
    });
    const moved = await patch({ startTime: '2026-12-08T11:00:00+02:00' });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    expect(length(moved.body.data)).toBe(30);
  });
});
