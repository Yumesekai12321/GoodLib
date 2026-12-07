import { expect, test } from '@playwright/test';

test('US-03 and US-09: catalog search and manual copy management keep the same stock', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill('goodlib-test');
  await page.getByLabel('Mật khẩu').fill('Goodlib-browser-test-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.getByRole('link', { name: 'Thêm sách', exact: true }).click();
  await page.getByRole('textbox', { name: 'Mã sách', exact: true }).fill('COPYWEB01');
  await page.getByRole('textbox', { name: 'Tên sách', exact: true }).fill('Chuyển mùa');
  await page.getByLabel('Tác giả', { exact: true }).fill('QUÁCH TẤN');
  await page.getByLabel('ISBN', { exact: true }).fill('978-0-306-40615-7');
  await page.getByRole('button', { name: 'Thêm sách', exact: true }).click();

  const titleRow = page.getByRole('row').filter({ hasText: 'COPYWEB01' });
  await page.getByRole('searchbox').fill('quách tấn');
  await page.getByRole('button', { name: 'Tìm kiếm' }).click();
  await expect(titleRow).toBeVisible();
  await page.getByRole('searchbox').fill('978 0-306-40615-7');
  await page.getByRole('button', { name: 'Tìm kiếm' }).click();
  await expect(titleRow).toBeVisible();
  await titleRow.getByRole('link', { name: 'Quản lý bản sách của COPYWEB01' }).click();
  await page.getByRole('link', { name: 'Thêm cuốn sách' }).click();
  await page.getByLabel('Mã cuốn').fill('web-barcode-1');
  await page.getByRole('button', { name: 'Thêm cuốn sách' }).click();
  await expect(page.getByText('1 / 1 bản còn trong kho')).toBeVisible();

  await page.getByRole('link', { name: 'Sửa cuốn WEB-BARCODE-1' }).click();
  await page.getByLabel('Mã cuốn').fill('web-barcode-2');
  await page.getByRole('button', { name: 'Lưu mã cuốn' }).click();
  await page.getByRole('link', { name: 'Xóa mềm cuốn WEB-BARCODE-2' }).click();
  await page.getByRole('button', { name: 'Xác nhận xóa mềm' }).click();
  await expect(page.getByText('0 / 0 bản còn trong kho')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chưa có cuốn sách nào' })).toBeVisible();
});
