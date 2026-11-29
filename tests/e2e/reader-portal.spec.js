import { test, expect } from '@playwright/test';

test('US-02/08: a reader can search the catalog and sees only their own loans', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill('goodlib-reader');
  await page.getByLabel('Mật khẩu').fill('Goodlib-browser-test-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL('/catalog');
  await page.getByRole('searchbox').fill('tô hoài');
  await page.getByRole('button', { name: 'Tìm kiếm' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'VN001' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'VN002' })).toHaveCount(0);

  await page.goto('/my-loans');
  await expect(page.getByRole('row').filter({ hasText: 'VN002' })).toContainText('2026-11-28');
  await expect(page.getByRole('row').filter({ hasText: 'IT001' })).toHaveCount(0);
  expect((await page.goto('/loans')).status()).toBe(403);
});
