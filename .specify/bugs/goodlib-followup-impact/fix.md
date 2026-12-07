# Sửa xung đột khi lưu sách và xác nhận mượn trả

- **Mã** `goodlib-followup-impact`
- **Ngày** 07/12/2026, giờ Việt Nam
- **Đánh giá** [assessment.md](assessment.md)
- **Trạng thái** Đã áp dụng trên bản local

## Thay đổi

| Phạm vi                       | Tệp chính                                                                                                  | Hành vi                                                                                                                                                                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sửa đầu sách                  | `bookController.js`, `bookSchemas.js`, `bookService.js`, `updateBook.js`, `books/form.ejs`                 | Đối chiếu trạng thái dữ liệu đầu sách và tồn kho trong giao dịch cập nhật. Khi lệch, giữ bản nháp, cho xem dữ liệu đang lưu và điền lại tổng số bản hiện tại trước khi lưu tiếp.                                                        |
| Mượn và gia hạn               | `loanController.js`, `loanSchemas.js`, `loanService.js` và các form mượn, mượn nhiều bản, gia hạn          | Đối chiếu ngày mượn và hạn trả trong giao dịch. Gia hạn cũng đối chiếu hạn đang lưu và số lần đã dùng. Dữ liệu đổi nhận 409 và hiện bản xem trước mới khi giao dịch vẫn đủ điều kiện.                                                   |
| Gửi lại mượn thủ công         | `009_checkout_operation.sql`, `loanRepository.js`, `loanService.js`, `loanController.js`, `loans/form.ejs` | Mã thao tác duy nhất được lưu với phiếu trong cùng giao dịch với lượt mượn, tồn và sự kiện. Cùng mã, người thao tác, độc giả và đầu sách mở lại phiếu gốc. Cùng mã mà đổi thông tin bị từ chối. Phiếu cũ nâng cấp có mã ở giá trị NULL. |
| Mã vạch lúc xác nhận đặt mượn | `reservationController.js`, `reservations/confirm.ejs`                                                     | Mã không tồn tại hiện lỗi trên form và giữ dữ liệu. Yêu cầu đặt mượn không tồn tại tiếp tục hiện trang 404.                                                                                                                             |

## Kiểm thử

- Sáu ca mới trong `tests/integration/followup-impact.test.js` bao phủ biểu mẫu cũ, hạn trả ở cả ba luồng cho mượn, mốc qua nửa đêm, hai tab gia hạn, gửi lại sau khi mở lại SQLite, và sửa mã vạch ngay trên form.
- Kiểm tra Chromium bổ sung thao tác sửa sách qua hai tab và sửa mã vạch trong luồng xác nhận đặt mượn.
- Các ca tích hợp sẵn có, smoke và acceptance lấy thông tin xác nhận từ biểu mẫu HTTP đã render. Định dạng mới áp dụng cho biểu mẫu web. Các lời gọi nội bộ đến service có thể dùng dữ liệu đầu vào hiện có.

## Xác minh local

- `npm test` đạt 105/105.
- `npm run test:e2e` đạt 14/14.
- `npm run test:acceptance` đạt 12/12. Migration chạy lặp với 9 mục và không thay đổi dữ liệu nghiệm thu ngoài dự kiến.
- `npm run test:smoke`, `npm run lint` và `git diff --check` đạt. Prettier đạt với tài liệu rà soát cũ đã được loại khỏi lần kiểm tra theo yêu cầu giữ nguyên tệp đó.
- Mọi thao tác kiểm thử dùng SQLite riêng. Chưa áp dụng migration lên dữ liệu thực.

## Quyết định triển khai

Lưu mã chống gửi lại bằng migration bổ sung cùng phiếu mượn. Form mở từ trước bản cập nhật cần xem lại dữ liệu và xác nhận bằng form mới.
