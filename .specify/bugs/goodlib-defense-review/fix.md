# Sửa luồng giữ sách, cho mượn và tồn kho

- Mã: `goodlib-defense-review` (từ bản rà soát trong cuộc trao đổi)
- Ngày: 07/12/2026
- Đánh giá: [assessment.md](assessment.md)
- Trạng thái: **applied** đối với đợt 1, GL-01–03 và quy tắc được duyệt của GL-04.

## Thay đổi

| Tệp                                                                                                                                                                                                                          | Nội dung                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/services/loanService.js`, `src/services/reservationService.js`, `src/repositories/reservationRepository.js`                                                                                                             | Dùng lượt giữ chưa hết hạn để tính tồn khả dụng và hạn mức chung. Gộp số bản theo đầu sách trước khi ghi phiếu. Xác nhận chuyển một lượt giữ sang lượt mượn trong cùng giao dịch và giữ chỗ đã có nếu hạn mức giảm. |
| `src/services/updateBook.js`, `src/services/archiveBook.js`, `src/services/bookCopyService.js`, `src/services/readerService.js`, `src/services/bookService.js`, `src/routes/books.js`, `src/routes/readers.js`, `src/app.js` | Bảo vệ lượt giữ khi giảm số bản, lưu trữ bản/đầu sách hoặc độc giả. Đồng nhất cách xác định thời điểm còn hiệu lực qua các route.                                                                                   |
| `src/repositories/inventoryRepository.js`, `src/services/stockAudit.js`, `src/server.js`                                                                                                                                     | Báo cảnh báo với dữ liệu cũ có lượt giữ lệch tồn hoặc gắn với bản ghi đã lưu trữ. Ứng dụng vẫn chạy để nhân viên có thể xử lý.                                                                                      |
| `README.md`                                                                                                                                                                                                                  | Mô tả tồn vật lý, tồn có thể mượn, hạn mức chung và cách đọc audit.                                                                                                                                                 |
| `tests/integration/reservation-invariants.test.js`, `tests/integration/loans.test.js`                                                                                                                                        | Bổ sung tám ca cho luồng liên quan, gồm tranh bản cuối trên hai kết nối, rollback và dữ liệu cũ.                                                                                                                    |

## Kiểm tra cục bộ

Bộ kiểm thử bốn file nghiệp vụ mượn và đặt giữ đạt **30/30**. Ca A giữ bản cuối chứng minh B bị từ chối qua chọn sách, quét mã và phiếu nhiều bản; A xác nhận đúng một lần. Báo cáo kiểm tra toàn bộ nằm ở hồ sơ xác minh của đợt này.

## Quyết định kỹ thuật

- `available_quantity` tiếp tục là tổng bản hoạt động trừ bản chưa trả. Số lượt giữ chỉ tham gia khi quyết định còn có thể mượn và có thể giảm tồn đến đâu.
- Giữ nguyên mặc định 5 bản/14 ngày. Xác nhận lượt giữ hợp lệ không tạo thêm chỗ trong hạn mức. Các điều kiện khác như không còn sách quá hạn vẫn được kiểm tra.
- Dữ liệu cũ vi phạm quy tắc mới được báo dưới dạng cảnh báo có mã đối chiếu. Chọn cách này để không khóa việc khởi động, trả sách hoặc từ chối lượt giữ. Không tự hủy hay sửa bản ghi.
- Giữ quy tắc mã đầu sách hiện hành. Tiền phạt, mã vạch khi đang mượn, thống kê lịch sử và thay đổi giao diện thuộc các đợt kế tiếp.
