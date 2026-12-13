import { expect, test } from '@playwright/test';

async function signIn(page, username, password = 'Goodlib-browser-test-2026!') {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test('librarian cannot see or open /users account management', async ({ page }) => {
  await signIn(page, 'goodlib-sprint4-librarian');
  await expect(page.getByRole('link', { name: 'Tài khoản', exact: true })).toHaveCount(0);
  const blocked = await page.goto('/users');
  expect(blocked.status()).toBe(403);
});

test('admin creates librarian and reader accounts, locks/unlocks, signs in, and verifies mobile layout', async ({
  page,
}) => {
  await signIn(page, 'goodlib-admin');
  await page.getByRole('link', { name: 'Tài khoản', exact: true }).click();
  await expect(page).toHaveURL('/users');
  await expect(page.getByRole('heading', { name: 'Quản lý tài khoản', exact: true })).toBeVisible();

  // Create new LIBRARIAN
  await page.getByRole('link', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page).toHaveURL('/users/new');
  await page.getByLabel('Tên đăng nhập').fill('e2e.staff.web');
  await page.getByLabel('Mật khẩu').fill('E2eStaffPass2026!');
  await page.getByLabel('Vai trò').selectOption('LIBRARIAN');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page).toHaveURL('/users?notice=created');
  await expect(page.getByRole('status')).toContainText('Đã tạo tài khoản mới.');

  const staffRow = page.getByRole('row').filter({ hasText: 'e2e.staff.web' });
  await expect(staffRow).toContainText('Thủ thư');
  await expect(staffRow).toContainText('Hoạt động');

  // Lock then unlock the created account
  await staffRow.getByRole('button', { name: 'Khóa tài khoản e2e.staff.web' }).click();
  await expect(page).toHaveURL('/users?notice=locked');
  await expect(staffRow).toContainText('Đã khóa');

  await staffRow.getByRole('button', { name: 'Mở khóa tài khoản e2e.staff.web' }).click();
  await expect(page).toHaveURL('/users?notice=unlocked');
  await expect(staffRow).toContainText('Hoạt động');

  // Create new READER with a brand-new reader card atomically
  await page.getByRole('link', { name: 'Tạo tài khoản', exact: true }).click();
  await page.getByLabel('Tên đăng nhập').fill('e2e.reader.web');
  await page.getByLabel('Mật khẩu').fill('E2eReaderPass2026!');
  await page.getByLabel('Vai trò').selectOption('READER');
  await page.getByLabel('Cách gắn thẻ độc giả').selectOption('new');
  await page.getByLabel('Mã thẻ độc giả mới').fill('WEBREAD01');
  await page.getByLabel('Họ và tên độc giả mới').fill('Lê Thảo Nguyên');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page).toHaveURL('/users?notice=created');

  const readerRow = page.getByRole('row').filter({ hasText: 'e2e.reader.web' });
  await expect(readerRow).toContainText('Độc giả');
  await expect(readerRow).toContainText('WEBREAD01');

  // Check mobile viewport (390x844) has no horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: 'artifacts/users-mobile.png', fullPage: true });

  // Log out and sign in with newly created reader account
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, 'e2e.reader.web', 'E2eReaderPass2026!');
  await expect(page).toHaveURL('/catalog');
});
