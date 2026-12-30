import { test, expect, type Page } from '@playwright/test';
import { confirmBooking } from '../support/booking';
import { E2E } from '../support/env';
import { query } from '../support/db';
import { addDays, athensDate } from '../support/dates';

/**
 * A service of 0 minutes is an extra: listed after the others as "No extra
 * time", booked only together with a service that takes time, and adding its
 * price but no minutes.
 */
const DATE = addDays(athensDate(), 46);
const CUSTOMER = 'E2E Extra';

test.beforeAll(async () => {
  await query(`insert into "Service"(id,"shopId",name,duration,price,"updatedAt") values ('sv-mask','s1','Face mask',0,1300,now()) on conflict (id) do nothing`);
  await query(`insert into "StaffService"(id,"userShopId","serviceId") values ('ss-mask','us1','sv-mask') on conflict (id) do nothing`);
});

test.afterAll(async () => {
  await query(`delete from "Booking" where "customerId" in (select id from "Customer" where name = $1)`, [CUSTOMER]);
  await query(`delete from "Customer" where name = $1`, [CUSTOMER]);
  await query(`delete from "StaffService" where id = 'ss-mask'`);
  await query(`delete from "Service" where id = 'sv-mask'`);
});

const pickDate = (page: Page, date: string) =>
  page.locator('#booking-date').evaluate((el, v) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, date);

test('an extra needs another service and adds no time', async ({ page }) => {
  await page.context().addCookies([{ name: 'lang', value: 'en', url: E2E.webUrl }]);
  await page.goto(`/${E2E.shop.slug}`);
  const group = page.getByRole('group', { name: 'Service', exact: true });
  await expect(group.getByRole('checkbox').last()).toContainText('Face mask');
  await expect(group.getByRole('checkbox').last()).toContainText('No extra time');

  // Alone it leads nowhere, and the page says why.
  await group.getByRole('checkbox', { name: /Face mask/ }).click();
  await expect(page.getByText('This is done alongside another service.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose a service to continue' })).toBeDisabled();

  await group.getByRole('checkbox', { name: /Haircut/ }).click();
  await expect(page.getByText('This is done alongside another service.', { exact: false })).toHaveCount(0);
  await expect(page.getByText('2 services · 30m · €28.00')).toBeVisible();
  await page.getByRole('button', { name: /^continue/i }).click();
  await page.getByRole('radiogroup').getByRole('radio').first().click();
  await pickDate(page, DATE);
  await page.getByRole('button', { name: '14:00', exact: true }).click();
  await page.getByRole('button', { name: /^continue/i }).click();
  await page.locator('#b-name').fill(CUSTOMER);
  await page.locator('#b-phone').fill('6900000454');
  await confirmBooking(page);
  await expect(page.locator('.success-check')).toBeVisible();

  const rows = await query<{ minutes: number; names: string }>(
    `select extract(epoch from (b."endTime" - b."startTime")) / 60 as minutes,
            (select string_agg(bs.name, ' + ' order by bs.position) from "BookingService" bs where bs."bookingId" = b.id) as names
     from "Booking" b join "Customer" c on c.id = b."customerId" where c.name = $1`,
    [CUSTOMER],
  );
  expect(rows).toHaveLength(1);
  expect(Number(rows[0].minutes)).toBe(30);
  expect(rows[0].names).toBe('Haircut + Face mask');
});
