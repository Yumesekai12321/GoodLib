# GoodLib · Báo cáo Sprint 2

**Kế hoạch 15–23/11/2026.** Ngày hoàn tất kỹ thuật **23/11/2026**.

## Mục tiêu và kết quả

Thủ thư và Quản trị đăng nhập vào khu vực nghiệp vụ. Thủ thư quản lý đầu sách,
từng bản sách và thẻ độc giả. Bạn đọc vào danh mục riêng để tìm theo tên, tác
giả hoặc ISBN và xem số bản còn.
[Đặc tả](../specs/001-circulation-and-access/spec.md) · [Backlog](../specs/001-circulation-and-access/tasks.md#sprint-2) · [Kịch bản demo](../README.md#sprint-2)

## Nghiệm thu theo WBS

| WBS             | Kết quả và bằng chứng                                                                                                                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2.1**         | Hoàn thiện mục tiêu, backlog Sprint 2 và đặc tả cho danh mục, tìm kiếm, phân quyền.                                                                                                                                                                                                                     |
| **2.2 · US-02** | Ba vai trò (`ADMIN`, `LIBRARIAN`, `READER`), phiên SQLite, bảo vệ CSRF. Mật khẩu sai bị từ chối. Bạn đọc mở trang nhân viên nhận 403. [Kiểm thử đăng nhập](../tests/integration/auth.test.js)                                                                                                           |
| **2.3 · US-03** | Thêm, sửa, xóa mềm đầu sách và từng bản. Tồn kho bám bản thực, giữ mã kể cả bản đã lưu trữ. Thiếu trường bắt buộc được báo lỗi. [Kiểm thử bản sách](../tests/integration/book-copies.test.js) · [CRUD danh mục](../tests/e2e/books.spec.js) · [Validation](../tests/integration/create-book.test.js)    |
| **2.4 · US-04** | Thêm, sửa thông tin liên hệ, tra thẻ theo mã hoặc tên. Mã trùng bị từ chối. Thẻ còn lượt mở được bảo vệ khỏi xóa mềm. [Kiểm thử độc giả](../tests/integration/readers.test.js)                                                                                                                          |
| **2.5 · US-09** | Tìm theo tên, tác giả, ISBN hoặc mã. Có số bản còn, chuẩn hóa tiếng Việt và ISBN. Đạt mục tiêu dưới 2 giây trong phép đo HTTP. [Tìm theo tên](../tests/integration/search.test.js) · [Tìm theo tác giả và ISBN](../tests/integration/book-copies.test.js) · [Benchmark](../scripts/benchmark-search.js) |
| **2.6**         | Màn hình sách, độc giả và tra cứu dùng khung EJS thống nhất. Biểu mẫu báo lỗi theo trường. [Giao diện tra cứu và bản sách](../tests/e2e/book-copies.spec.js)                                                                                                                                            |
| **2.7**         | Hoàn tất kiểm thử hộp đen đăng nhập, phân quyền, CRUD đầu sách/bản sách, thẻ độc giả và tra cứu.                                                                                                                                                                                                        |
| **2.8**         | Tích hợp hoàn chỉnh phân hệ Sprint 2, hồi quy danh mục Sprint 1 đạt 12/12 bước.                                                                                                                                                                                                                         |

## Kết quả kiểm thử

Bộ kiểm thử Sprint 2 chạy qua toàn bộ ca tích hợp danh mục, bản sách, độc giả,
xác thực, tìm kiếm, E2E Chromium (`books.spec.js`, `book-copies.spec.js`),
`npm run lint`, `npm run format:check`, smoke test và 12/12 bước hồi quy danh mục
trên SQLite tạm.

Trên 10.000 đầu sách và 180 phản hồi HTTP loopback mỗi lần chạy, p95 cao nhất
theo truy vấn là **10,66 ms trên Windows** và **12,00 ms trên Ubuntu**.

## Review và Retrospective

Nhóm demo đầy đủ luồng đăng nhập ba vai trò, quản lý đầu sách, bản sách, thẻ độc
giả và tra cứu bằng tài khoản Bạn đọc; làm nền tảng trực tiếp cho Sprint 3
(mượn/trả, gia hạn, quá hạn).
