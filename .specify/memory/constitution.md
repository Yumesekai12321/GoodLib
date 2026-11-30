# Nguyên tắc phát triển GoodLib

## I. Phạm vi và hợp đồng

Sprint 1 là nền danh mục sách. Sprint 2–3 mở rộng độc giả, mượn trả và
quản trị truy cập theo WBS. Mỗi thay đổi bám yêu cầu được giao, với tiêu chí
nghiệm thu kiểm tra được. Quy tắc nghiệp vụ chưa có quyết định và chức năng
Sprint 4 cần được duyệt trước khi triển khai.

## II. Kiến trúc hiện có

Dùng Node.js 24 ESM, Express, EJS, SQLite, better-sqlite3 và Zod. Giữ luồng
route → controller → service → repository. Validate đầu vào ở server, đặt
SQL nghiệp vụ trong repository, đặt transaction cho thao tác ghi trong service
và escape dữ liệu trong EJS. Mã nguồn, định danh và commit dùng tiếng Anh.
Giao diện và tài liệu bàn giao dùng tiếng Việt.

## III. Toàn vẹn danh mục và số lượng

Server từ chối `available_quantity` từ form. Trong transaction, số còn bằng
tổng trừ số lượt mượn chưa trả. Ghi lượt mượn, số còn và sự kiện trong
cùng transaction. Mỗi bản sách chỉ được có một lượt mở. Xóa mềm bằng
`is_active=0` và giữ mã đầu sách, mã bản, mã độc giả duy nhất kể cả với bản
ghi đã ẩn. Tìm tên và tác giả theo NFC và chữ thường tiếng Việt, giữ dấu.
Dùng migration mới nếu phải thay đổi lược đồ đã áp dụng.

## IV. Kiểm tra và bàn giao

Kiểm thử trên SQLite riêng. Giữ nguyên dữ liệu thật và tránh reset DB. Chạy
lint, kiểm tra định dạng, kiểm thử tích hợp và Playwright. Khi thay đổi hợp
đồng, bổ sung kiểm thử phù hợp với rủi ro và cập nhật tài liệu liên quan.
Báo các file, hành vi, lệnh đã chạy, kết quả thực tế và vấn đề còn lại. Kết
quả kiểm tra trên mỗi hệ điều hành cần bằng chứng của môi trường đó.

## V. Quyền hạn với Git

Giữ tác giả của các commit hiện có và dùng đúng danh tính khi tạo commit.
Push, merge và deploy cần được người dùng cho phép.

## Duy trì

Các nguyên tắc trên ghi lại quy tắc hiện hành trong [AGENTS.md](../../AGENTS.md),
[đặc tả tổng thể](<../../initial (1).md>), [README](../../README.md) và
[báo cáo Sprint 1](../../docs/sprint-1-report.md). Cập nhật tài liệu này khi
thay đổi quy tắc đã được duyệt. Đối chiếu tài liệu nguồn và quyết định mới nhất
khi có khác biệt.

**Phiên bản** 1.1.0 · **Ngày thông qua** 29/11/2026 · **Cập nhật** 29/11/2026
