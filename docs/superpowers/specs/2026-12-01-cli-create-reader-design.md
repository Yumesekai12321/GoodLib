# Thiết kế: CLI tạo thẻ độc giả cùng tài khoản

## Mục tiêu

Khi cấp tài khoản `READER` cho mã thẻ chưa có, người vận hành có thể hoàn tất
bằng CLI thay vì phải tạo thẻ trước trên giao diện. Không lưu hồ sơ bằng họ tên
giả; CLI hỏi họ tên bắt buộc. Email và số điện thoại giữ tùy chọn, mặc định để
trống.

## Phạm vi và hợp đồng

- Giữ cú pháp `npm run db:create-user -- <username> READER <reader-code>`.
- Nếu mã thẻ chưa tồn tại, hỏi họ tên sau bước nhập mật khẩu; chuẩn hóa và kiểm
  tra dữ liệu theo `readerSchema` hiện có.
- Nếu mã thẻ đã tồn tại và đang hoạt động, chỉ liên kết tài khoản như hiện tại.
- Nếu mã thẻ tồn tại nhưng đã lưu trữ, từ chối; không tạo hồ sơ trùng mã.
- Tạo thẻ mới và tài khoản trong cùng transaction. Nếu tạo tài khoản thất bại,
  rollback cả thẻ mới.
- Vai trò `ADMIN` và `LIBRARIAN` giữ nguyên hành vi.

## Các cách đã cân nhắc

1. Dùng tên đăng nhập làm họ tên: ít thao tác nhưng tạo hồ sơ sai dữ liệu.
2. Hỏi họ tên khi mã thẻ chưa tồn tại: giữ dữ liệu đúng, tương thích với lệnh
   hiện hành và tránh thêm cú pháp; chọn cách này.
3. Bắt buộc truyền họ tên qua đối số CLI: phù hợp tự động hóa nhưng làm lệnh dài
   hơn và có thể để thông tin cá nhân trong lịch sử terminal.

## Ràng buộc và kiểm tra

Giữ kiến trúc dịch vụ/repository, validation Zod và SQLite hiện tại. Bổ sung
kiểm thử tích hợp cho trường hợp tạo mới thành công, liên kết thẻ có sẵn, từ chối
mã đã lưu trữ và rollback nếu không tạo được tài khoản. Không thao tác trên DB
thật trong kiểm thử.
