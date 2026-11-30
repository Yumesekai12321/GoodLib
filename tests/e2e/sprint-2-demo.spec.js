import { expect, test } from '@playwright/test';

test('S2-09: demo rejects a wrong password and preserves reader edits after duplicate rejection', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill('goodlib-s2-demo');
  await page.getByLabel('Mật khẩu').fill('Wrong-demo-password!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Mật khẩu').fill('Goodlib-browser-test-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL('/books');

  await page.goto('/readers/new');
  await page.getByLabel('Mã độc giả').fill('S2DEMO09');
  await page.getByLabel('Họ và tên').fill('Độc giả demo Sprint 2');
  await page.getByRole('button', { name: 'Thêm độc giả', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'S2DEMO09' });
  await row.getByRole('link', { name: 'Sửa S2DEMO09', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('s2-demo@example.com');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(row).toContainText('s2-demo@example.com');

  await page.goto('/readers/new');
  await page.getByLabel('Mã độc giả').fill('s2demo09');
  await page.getByLabel('Họ và tên').fill('Thẻ trùng cần từ chối');
  const rejected = page.waitForResponse(
    (response) => response.url().endsWith('/readers') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Thêm độc giả', exact: true }).click();
  expect((await rejected).status()).toBe(409);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.screenshot({ path: 'artifacts/s2-09-duplicate-reader.png', fullPage: true });

  await page.goto('/readers');
  await page.getByRole('searchbox').fill('s2demo09');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Độc giả demo Sprint 2');
  await expect(row).toContainText('s2-demo@example.com');
  await page.screenshot({ path: 'artifacts/s2-09-reader-search.png', fullPage: true });
});
