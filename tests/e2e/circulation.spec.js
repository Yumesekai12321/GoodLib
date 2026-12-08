import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill('goodlib-circulation');
  await page.getByLabel('Mật khẩu').fill('Goodlib-browser-test-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
});

test('borrow and return one copy with a due-date preview and preserved reader history', async ({
  page,
}) => {
  await page.goto('/loans/new');
  await expect(page.getByRole('heading', { name: 'Mượn sách', exact: true })).toBeVisible();
  await page.goto('/readers/new');
  await page.getByLabel('Mã độc giả').fill('E2EBORROW');
  await page.getByLabel('Họ và tên').fill('Độc giả mượn sách');
  await page.getByRole('button', { name: 'Thêm độc giả', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'E2EBORROW' })).toBeVisible();

  await page.goto('/loans/new');
  await page.getByLabel('Độc giả', { exact: true }).selectOption({
    label: 'E2EBORROW · Độc giả mượn sách',
  });
  await page.getByLabel('Sách', { exact: true }).selectOption({
    label: 'VN001 · Dế Mèn phiêu lưu ký (5 bản có thể mượn)',
  });
  await expect(page.locator('#bookId option').filter({ hasText: 'VN005' })).toHaveCount(0);
  await expect(page.getByText('Hạn trả dự kiến')).toContainText('2026-12-13');
  await page.screenshot({ path: 'artifacts/loans-borrow-form.png', fullPage: true });
  await page.getByRole('button', { name: 'Xác nhận mượn', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Còn trong kho: 4');

  const row = page.getByRole('row').filter({ hasText: 'E2EBORROW' });
  await expect(row).toContainText('Đang mượn');
  await expect(row).toContainText('2026-12-13');
  await row.getByRole('link', { name: 'Trả sách' }).click();
  await expect(page.getByRole('heading', { name: 'Xác nhận trả sách' })).toBeVisible();
  await page.getByRole('link', { name: 'Hủy', exact: true }).click();
  await expect(row).toContainText('Đang mượn');
  await row.getByRole('link', { name: 'Trả sách' }).click();
  await page.getByRole('button', { name: 'Xác nhận trả sách', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã trả sách');
  await expect(row).toContainText('Đã trả');
  await expect(row.getByRole('link', { name: 'Trả sách' })).toHaveCount(0);

  await page.getByLabel('Trạng thái').selectOption('open');
  await page.getByRole('button', { name: 'Lọc', exact: true }).click();
  await expect(row).toHaveCount(0);
  await page.getByLabel('Trạng thái').selectOption('returned');
  await page.getByRole('button', { name: 'Lọc', exact: true }).click();
  await row.getByRole('link', { name: /E2EBORROW/ }).click();
  await expect(page.getByRole('heading', { name: 'Lịch sử mượn sách' })).toBeVisible();
  await expect(row).toContainText('Đã trả');
  await expect(row).toContainText('VN001');

  await page.goto('/books?q=VN001');
  await expect(page.getByRole('row').filter({ hasText: 'VN001' }).locator('.quantity')).toHaveText([
    '5',
    '5',
    '5',
  ]);
});

test('overdue screen shows historical open loans and fits a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/loans/overdue');
  await expect(page.getByRole('heading', { name: 'Sách quá hạn', exact: true })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'E2EOVERDUE' });
  await expect(row).toContainText('2026-11-28');
  await expect(row).toContainText('Quá hạn');
  await expect(row.getByRole('cell', { name: '1', exact: true })).toBeVisible();
  await expect(row.getByRole('link', { name: 'Gia hạn' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: 'artifacts/loans-overdue-mobile.png', fullPage: true });
});

test('scans a reader card and exact copy, renews once, and records staff actions', async ({
  page,
}) => {
  await page.goto('/readers/new');
  await page.getByLabel('Mã độc giả').fill('E2ESCAN');
  await page.getByLabel('Họ và tên').fill('Độc giả quét thẻ');
  await page.getByRole('button', { name: 'Thêm độc giả', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'E2ESCAN' })).toBeVisible();

  await page.goto('/loans/new');
  await expect(page.getByRole('form', { name: 'Mượn theo mã vạch' })).toBeVisible({
    timeout: 3000,
  });
  const readerCode = page.getByLabel('Mã thẻ độc giả', { exact: true });
  const copyCode = page.getByLabel('Mã vạch bản sách', { exact: true });
  await copyCode.fill('SCANVN003');
  await readerCode.fill('e2escan');
  await readerCode.press('Enter');
  await expect(copyCode).toBeFocused();
  await expect(copyCode).toHaveValue('');
  await copyCode.fill('SCANVN003');
  await copyCode.press('Enter');
  await expect(page.getByRole('status')).toContainText('Đã cho mượn sách VN003');

  const row = page.getByRole('row').filter({ hasText: 'E2ESCAN' });
  await expect(row).toContainText('SCANVN003');
  await row.getByRole('link', { name: 'Gia hạn' }).click();
  await expect(page.getByRole('heading', { name: 'Xác nhận gia hạn' })).toBeVisible();
  await expect(page.getByText('Hạn trả mới')).toContainText('2026-12-27');
  await page.getByRole('button', { name: 'Xác nhận gia hạn', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã gia hạn');
  await expect(row).toContainText('2026-12-27');
  await expect(row.getByRole('link', { name: 'Gia hạn' })).toHaveCount(0);

  const returnCode = page.getByLabel('Mã vạch để trả sách', { exact: true });
  await returnCode.fill('scanvn003');
  await returnCode.press('Enter');
  await expect(page.getByRole('heading', { name: 'Xác nhận trả sách' })).toBeVisible();
  await expect(page.getByText('Mã vạch bản sách')).toContainText('SCANVN003');
  await page.getByRole('button', { name: 'Xác nhận trả sách', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã trả sách');

  await row.getByRole('link', { name: 'Nhật ký' }).click();
  await expect(page.getByRole('heading', { name: 'Nhật ký mượn trả' })).toBeVisible();
  await expect(page.getByText('Mã vạch bản sách')).toContainText('SCANVN003');
  const renewal = page.getByRole('row').filter({ hasText: 'Gia hạn' });
  await expect(renewal).toContainText('2026-12-13');
  await expect(renewal).toContainText('2026-12-27');
  await expect(renewal).toContainText('goodlib-circulation');
  await expect(renewal).toContainText('2026-11-29');
  await expect(page.getByRole('row').filter({ hasText: 'Cho mượn' })).toContainText(
    'goodlib-circulation',
  );
  await expect(page.getByRole('row').filter({ hasText: 'Trả sách' })).toContainText(
    'goodlib-circulation',
  );
});

test('scans two copies into one slip and returns only the scanned copy', async ({ page }) => {
  await page.goto('/readers/new');
  await page.getByLabel('Mã độc giả').fill('E2ESLIP');
  await page.getByLabel('Họ và tên').fill('Độc giả phiếu nhiều bản');
  await page.getByRole('button', { name: 'Thêm độc giả', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'E2ESLIP' })).toBeVisible();

  await page.goto('/loans/new');
  await page.getByRole('link', { name: 'Mượn nhiều bản' }).click();
  const reader = page.getByLabel('Mã thẻ độc giả');
  const copies = page.getByLabel('Mã vạch các bản sách');
  await reader.fill('e2eslip');
  await reader.press('Enter');
  await expect(copies).toBeFocused();
  await copies.pressSequentially('BATCHVN004A');
  await copies.press('Enter');
  await copies.pressSequentially('batchvn004a');
  await expect(page.locator('[data-batch-count]')).toHaveText('2 mã đã nhập');
  await page.getByRole('button', { name: 'Lập phiếu mượn' }).click();
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(page.getByText('Mã bản BATCHVN004A bị trùng.', { exact: false })).toBeVisible();
  await expect(reader).toHaveValue('e2eslip');
  await expect(copies).toHaveValue('BATCHVN004A\nbatchvn004a');
  await copies.fill('BATCHVN004A\nbatchvn004b');
  await copies.press('Enter');
  await page.getByRole('button', { name: 'Lập phiếu mượn' }).click();

  await expect(page.getByRole('heading', { name: /Phiếu mượn #\d+/ })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Đã lập phiếu mượn cho 2 bản');
  const slipUrl = new URL(page.url()).pathname;
  const first = page.getByRole('row').filter({ hasText: 'BATCHVN004A' });
  const second = page.getByRole('row').filter({ hasText: 'BATCHVN004B' });
  await expect(first).toContainText('2026-12-13');
  await expect(second).toContainText('2026-12-13');

  await page.goto('/loans');
  const returnCode = page.getByLabel('Mã vạch để trả sách');
  await returnCode.fill('batchvn004a');
  await returnCode.press('Enter');
  await page.getByRole('button', { name: 'Xác nhận trả sách' }).click();
  await expect(page.getByRole('status')).toContainText('Đã trả sách');
  await page.goto(slipUrl);
  await expect(first).toContainText('Đã trả');
  await expect(second).toContainText('Đang mượn');
});
