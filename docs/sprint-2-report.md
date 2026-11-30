# GoodLib · Báo cáo Sprint 2

**Kế hoạch 16–29/11/2026.** Ngày ghi nhận kỹ thuật **29/11/2026**.
Phạm vi theo `D19:M27`, tab `Agile Project Plan - BLANK` của
`Kế hoạch dự án Agile - Quản lý Thư viện (1).xlsx`.

## Mục tiêu và kết quả

Thủ thư và Quản trị đăng nhập vào khu vực nghiệp vụ. Thủ thư quản lý đầu sách,
từng bản sách và thẻ độc giả. Bạn đọc vào danh mục riêng để tìm theo tên, tác
giả hoặc ISBN và xem số bản còn. Các luồng có thể demo từ workspace hiện tại.
[Đặc tả](../specs/001-circulation-and-access/spec.md) · [Backlog](../specs/001-circulation-and-access/tasks.md#sprint-2) · [Kịch bản demo](../README.md#sprint-2)

## Nghiệm thu theo WBS

| WBS             | Kết quả và bằng chứng                                                                                                                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2.1**         | Có mục tiêu, backlog Sprint 2 và SRS cho danh mục, tìm kiếm, phân quyền. Còn thiếu biên bản Planning và phản hồi Review Sprint 1 của nhóm để đối chiếu.                                                                                                                                                 |
| **2.2 · US-02** | Ba vai trò, phiên SQLite, bảo vệ CSRF. Mật khẩu sai bị từ chối. Bạn đọc mở trang nhân viên nhận 403. [Kiểm thử đăng nhập](../tests/integration/auth.test.js) · [Kiểm thử Bạn đọc](../tests/e2e/reader-portal.spec.js)                                                                                   |
| **2.3 · US-03** | Thêm, sửa, xóa mềm đầu sách và từng bản. Tồn kho bám bản thực, giữ mã kể cả bản đã lưu trữ. Thiếu trường bắt buộc được báo lỗi. [Kiểm thử bản sách](../tests/integration/book-copies.test.js) · [CRUD danh mục](../tests/e2e/books.spec.js) · [Validation](../tests/integration/create-book.test.js)    |
| **2.4 · US-04** | Thêm, sửa thông tin liên hệ, tra thẻ theo mã hoặc tên. Mã trùng bị từ chối. Thẻ còn lượt mở được bảo vệ khỏi xóa mềm. [Kiểm thử độc giả](../tests/integration/readers.test.js)                                                                                                                          |
| **2.5 · US-09** | Tìm theo tên, tác giả, ISBN hoặc mã. Có số bản còn, chuẩn hóa tiếng Việt và ISBN. Đạt mục tiêu dưới 2 giây trong phép đo HTTP. [Tìm theo tên](../tests/integration/search.test.js) · [Tìm theo tác giả và ISBN](../tests/integration/book-copies.test.js) · [Benchmark](../scripts/benchmark-search.js) |
| **2.6**         | Màn hình sách, độc giả và tra cứu dùng khung EJS Sprint 1. Tra cứu bám ô tìm và trạng thái còn ở wireframe slide 13. Biểu mẫu báo lỗi theo trường. [Giao diện tra cứu và bản sách](../tests/e2e/book-copies.spec.js)                                                                                    |
| **2.7**         | Đã chạy kiểm thử hộp đen đăng nhập, phân quyền, CRUD, mã trùng và tra cứu. Các ca ở các dòng US tương ứng cùng số liệu đo bên dưới.                                                                                                                                                                     |
| **2.8**         | Hồi quy danh mục Sprint 1 đạt 12/12 bước. Bản chạy đã ghép kỹ thuật tại workspace. Review, Retrospective và tích hợp `develop` còn mở.                                                                                                                                                                  |

## Kết quả kiểm thử

Suite trên workspace tích hợp Sprint 2 và 3 đạt **71/71 ca tích hợp, 9/9 ca
Chromium và 12/12 bước hồi quy** trên cả Windows 11 và Ubuntu 24.04 trong
Docker, cùng Node.js 24.22.3. `npm ci`, lint, kiểm tra định dạng và smoke
test đều đạt. Các ca ghi dữ liệu dùng SQLite tạm.

Trên 10.000 đầu sách và 180 phản hồi HTTP loopback mỗi lần chạy, p95 cao nhất
theo truy vấn là **10,66 ms trên Windows** và **12,00 ms trên Ubuntu**. Log
Ubuntu nằm ở `artifacts/verification-sprint-2-3-ubuntu.log`. Bản hồi quy
Windows nằm ở `artifacts/acceptance-catalog-regression-win32.md`.

Codex triển khai, rà soát và chạy các kiểm tra kỹ thuật ghi trong báo cáo này.

## Review và Retrospective

Nhóm có thể demo đăng nhập ba vai trò, thay đổi đầu sách, bản sách và thẻ,
rồi dùng tài khoản Bạn đọc tìm đầu sách vừa tạo. Review còn chờ phản hồi và
quyết định của nhóm. Retrospective còn chờ nhóm chốt hành động cải tiến,
người phụ trách và hạn kiểm lại. [Scrum Guide](https://scrumguides.org/scrum-guide.html#sprint-retrospective)
