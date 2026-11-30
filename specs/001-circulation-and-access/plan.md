# Kế hoạch triển khai danh mục và mượn trả

1. Giữ danh mục Sprint 1 và ledger migration. Migration 004 bổ sung ISBN,
   bản sách, liên kết lượt với bản và backfill dữ liệu hiện có. Migration
   005 bổ sung liên kết tài khoản Bạn đọc và giữ nguyên ID người thực hiện.
   Migration 006 bổ sung phiếu và gán một phiếu riêng cho mỗi lượt cũ để
   giữ dữ liệu khi bản cũ chưa có thông tin nhóm bản.
2. Dùng transaction ghi SQLite cho mượn, trả, gia hạn và chỉnh tồn. Cấp bản
   đang rảnh hoặc bản đọc được từ mã. Khóa duy nhất chặn hai lượt mở cho một
   bản. Dùng lịch thư viện để tính hạn 14 ngày và quá hạn.
3. Thêm danh mục tra cứu và lịch sử riêng cho Bạn đọc. Quyền đọc lịch sử
   xuất phát từ tài khoản đã xác thực. Lọc quyền, CSRF và escape EJS theo
   nguyên tắc hiện có.
4. Dùng lại form xác nhận rồi redirect 303 cho thay đổi. Hỗ trợ thiết bị
   quét hoạt động như bàn phím và nhập thủ công. Hiển thị ngày trễ và nhật ký.
5. Chạy kiểm thử tích hợp, E2E và hồi quy trên DB riêng. Dùng số đo thực tế
   cho tìm kiếm. Phần Review/Retro của nhóm cần người thực sự tham dự.

## Hợp đồng HTTP

- Giữ `/books` và `/readers` cho thủ thư và quản trị. Bản sách chỉnh từ
  đầu sách. Bạn đọc vào `/catalog` và `/my-loans`.
- `GET /loans/new` và `POST /loans` nhận cặp mã thẻ/mã bản hoặc lựa chọn.
  `GET/POST /loans/batch` nhận mã thẻ và tối đa 5 mã bản riêng biệt.
  `GET /loans/slips/:id` hiển thị phiếu cho nhân viên.
  `GET /loans/return` tra bản đang mượn. `GET/POST /loans/:id/return` và
  `GET/POST /loans/:id/renew` xem trước và xác nhận.
- `GET /loans/:id/events` hiện nhật ký cho nhân viên. `GET /loans/overdue`
  hiện số ngày quá hạn.
- Giữ 400 cho tham số hỏng, 404 khi không có bản ghi, 409 cho xung đột,
  422 cho form sai, 403 cho quyền hoặc CSRF.
