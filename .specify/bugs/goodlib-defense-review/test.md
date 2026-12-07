# Xác minh đợt 1: đặt giữ, mượn và tồn kho

- Mã: `goodlib-defense-review`
- Ngày: 07/12/2026, giờ Việt Nam
- Đánh giá: [assessment.md](assessment.md)
- Bản sửa: [fix.md](fix.md)
- Kết quả: **verified** đối với GL-01–03 và quy tắc hạn mức của GL-04 trong đợt 1.

## Các kiểm tra đã thực hiện

| Kiểm tra                                          | Kết quả                | Bằng chứng                                                                                                                                                                                                       |
| ------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tái hiện bằng HTTP và SQLite                      | Đạt                    | B bị trả 409 qua chọn sách, quét mã và phiếu nhiều bản sau khi A giữ bản cuối. A xác nhận được một lần. Phiếu lớn hơn tồn khả dụng bị từ chối toàn bộ.                                                           |
| Tái hiện bằng Chromium với hai vai trò            | Đạt                    | Bạn đọc đặt giữ. Thủ thư quét cho B gặp xung đột 409, sau đó xác nhận thành công cho A. Bản ghi giữ có trạng thái CONFIRMED, mã độc giả R-A, số còn 0.                                                           |
| Hạn mức, mốc hết hạn và lưu trữ                   | Đạt                    | Lượt giữ tính vào hạn mức. Vẫn chuyển được lượt giữ hợp lệ sau khi hạ hạn mức. Hủy, từ chối và hết hạn không làm tăng tồn. Chặn đủ các đường giảm tồn và lưu trữ.                                                |
| Cạnh tranh và rollback                            | Đạt                    | Hai kết nối tranh bản cuối, chỉ người đã đặt giữ mượn thành công. Mô phỏng lỗi cập nhật xác nhận, phiếu, lượt, tồn và nhật ký đều được hoàn tác.                                                                 |
| Audit trên dữ liệu thử                            | Đạt                    | AC-12 đạt. Dữ liệu giả lập từ bản cũ có lượt giữ thiếu tồn hoặc độc giả đã lưu trữ tạo cảnh báo và không bị sửa.                                                                                                 |
| `node --test` trên bốn file mượn và đặt giữ       | Đạt                    | 30/30.                                                                                                                                                                                                           |
| `npm test`                                        | Đạt                    | 95/95.                                                                                                                                                                                                           |
| `npm run test:e2e`                                | Đạt                    | 13/13 Chromium.                                                                                                                                                                                                  |
| `npm run test:smoke` và `npm run test:acceptance` | Đạt                    | SMOKE PASS và 12/12 bước.                                                                                                                                                                                        |
| `npm run lint` và `git diff --check`              | Đạt                    | Exit 0.                                                                                                                                                                                                          |
| `npm run format:check`                            | Có một cảnh báo có sẵn | Chỉ bản đánh giá ban đầu `assessment.md` chưa theo Prettier. Bản đánh giá được giữ nguyên theo quy trình Bug Fix. Chạy Prettier toàn repo với riêng tệp đó được loại khỏi lần kiểm tra, các tệp còn lại đều đạt. |

## Phạm vi xác minh

Các lượt kiểm thử chạy trên SQLite thử nghiệm. Nếu dữ liệu cũ có lượt giữ không còn đáp ứng được, audit báo để nhân viên đối chiếu và xử lý trong màn hình Đặt mượn. Xác minh này không áp dụng cho tiền phạt, đổi mã vạch, thống kê lịch sử hay giao diện của các đợt kế tiếp.
