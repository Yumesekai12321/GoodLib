import { expect, test } from '@playwright/test';

async function signIn(page, username) {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu').fill('Goodlib-browser-test-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test('librarian sees Statistics nav, is blocked from /settings, and views dashboard', async ({
  page,
}) => {
  await signIn(page, 'goodlib-sprint4-librarian');
  await expect(page.getByRole('link', { name: 'Thống kê', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Quy định', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Thống kê', exact: true }).click();
  await expect(page).toHaveURL('/statistics');
  await expect(page.getByRole('heading', { name: 'Thống kê', exact: true })).toBeVisible();
  await expect(page.locator('svg.stats-chart')).toBeVisible();

  const blocked = await page.goto('/settings');
  expect(blocked.status()).toBe(403);
});

test('admin updates circulation policy settings, verifies persistence, and restores defaults', async ({
  page,
}) => {
  await signIn(page, 'goodlib-admin');
  await page.getByRole('link', { name: 'Quy định', exact: true }).click();
  await expect(page).toHaveURL('/settings');
  await expect(page.getByRole('heading', { name: 'Quy định mượn trả', exact: true })).toBeVisible();

  const fineInput = page.getByLabel('Tiền phạt quá hạn mỗi ngày (VNĐ)');
  await fineInput.fill('3000');
  await page.getByRole('button', { name: 'Lưu quy định', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã lưu cấu hình quy định mượn trả.');

  await page.reload();
  await expect(fineInput).toHaveValue('3000');

  // Restore default 2000 VND/day before subsequent tests.
  await fineInput.fill('2000');
  await page.getByRole('button', { name: 'Lưu quy định', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã lưu cấu hình quy định mượn trả.');
});

test('returning an overdue loan previews and records fine, updates statistics, and fits mobile viewport', async ({
  page,
}) => {
  await signIn(page, 'goodlib-admin');
  await page.goto('/loans/overdue');
  const row = page.getByRole('row').filter({ hasText: 'E2EFINE' });
  await expect(row).toContainText('10.000 ₫ (tạm tính)');
  await row.getByRole('link', { name: 'Trả sách' }).click();

  await expect(page.getByRole('heading', { name: 'Xác nhận trả sách' })).toBeVisible();
  await expect(page.getByText('Trả sách quá hạn 5 ngày.')).toBeVisible();
  await expect(page.getByText('Tiền phạt sẽ ghi nhận:')).toContainText('10.000 ₫');
  await page.screenshot({ path: 'artifacts/loans-return-fine.png', fullPage: true });
  await page.getByRole('button', { name: 'Xác nhận trả sách', exact: true }).click();

  await expect(page.getByRole('status')).toContainText(
    'Đã trả sách. Trễ 5 ngày · Tiền phạt: 10.000 ₫.',
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/statistics');
  await expect(page.getByRole('heading', { name: 'Thống kê', exact: true })).toBeVisible();
  await expect(page.locator('.stats-grid')).toContainText('10.000 ₫');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: 'artifacts/statistics-mobile.png', fullPage: true });
});

test('reader reserves an available book with expiry and librarian confirms it anytime', async ({
  page,
}) => {
  await signIn(page, 'goodlib-reserve-reader');
  await expect(page).toHaveURL('/catalog');
  await expect(
    page
      .getByRole('navigation', { name: 'Điều hướng chính' })
      .getByRole('link', { name: 'Đặt mượn của tôi', exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Đặt mượn IT001', exact: true }).click();
  await expect(page).toHaveURL(/\/my-reservations\?notice=reserved/);
  await expect(page.getByRole('status')).toContainText('Đã gửi yêu cầu đặt mượn sách.');

  const myRow = page.getByRole('row').filter({ hasText: 'IT001' });
  await expect(myRow).toContainText('Chờ xác nhận');
  await expect(myRow).toContainText('2026-11-30 12:00');
  await page.screenshot({ path: 'artifacts/reader-reservations.png', fullPage: true });

  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, 'goodlib-sprint4-librarian');

  await page.getByRole('link', { name: 'Đặt mượn', exact: true }).click();
  await expect(page).toHaveURL('/reservations');
  const staffRow = page.getByRole('row').filter({ hasText: 'E2ERESERVE' });
  await expect(staffRow).toContainText('Chờ xác nhận');
  await staffRow.getByRole('link', { name: 'Xác nhận mượn', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Xác nhận đặt mượn #\d+/ })).toBeVisible();
  const barcode = page.getByLabel('Mã vạch bản sách (tùy chọn)');
  await barcode.fill('UNKNOWN-E2E-BARCODE');
  await page.getByRole('button', { name: 'Xác nhận cho mượn', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Không tìm thấy bản sách mã UNKNOWN-E2E-BARCODE',
  );
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(barcode).toHaveValue('UNKNOWN-E2E-BARCODE');
  await barcode.fill('');
  await page.getByRole('button', { name: 'Xác nhận cho mượn', exact: true }).click();
  await expect(page).toHaveURL(/\/reservations\?notice=confirmed/);
  await expect(page.getByRole('status')).toContainText('Đã xác nhận đặt mượn');
  await expect(page.getByRole('row').filter({ hasText: 'E2ERESERVE' })).toContainText(
    'Đã xác nhận',
  );
  await page.screenshot({ path: 'artifacts/staff-reservations.png', fullPage: true });
});
