# GoodLib · Báo cáo cá nhân · Nguyễn Ngọc Tiến · Sprint 1

## Phạm vi phụ trách

Xây dựng luồng thêm, sửa tổng số cuốn trong transaction và xóa mềm sách có xác nhận.
[Báo cáo tổng hợp Sprint 1](../../sprint-1-report.md)

## Kết quả thực hiện

| Mã WBS | Ngày hoàn thành | Nội dung thực hiện và kết quả                                                                | Minh chứng                                                                | Trạng thái |
| ------ | --------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------- |
| S1-04  | 11/11/2026      | Bổ sung luồng thêm sách, kiểm tra dữ liệu phía máy chủ bằng Zod và hiển thị lỗi theo trường. | Commit `4939218` (`Nguyen Ngoc Tien`), `createBook.js`, `bookSchemas.js`. | Hoàn thành |
| S1-05  | 11/11/2026      | Bổ sung cập nhật sách và tồn trong giao dịch, kiểm tra số còn và xác nhận xóa mềm.           | Commit `4939218`, `updateBook.js`, `archiveBook.js`, `archive.ejs`.       | Hoàn thành |
