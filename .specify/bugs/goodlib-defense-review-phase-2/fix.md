# Sửa tiền phạt, mã vạch và thống kê

- Mã: `goodlib-defense-review-phase-2` (từ phạm vi đợt 2 đã được duyệt).
- Đánh giá: [assessment.md](assessment.md).
- Trạng thái: **applied**.

| Mã           | Thay đổi                                                                                                                                                                                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GL-16        | `loanController.js`, `loanSchemas.js`, `loanService.js` và `return.ejs` đối chiếu số ngày trễ và tiền tạm tính với giá trị tính lại trong giao dịch SQLite. Khi lệch, trả 409, hiện số mới và chờ xác nhận. Máy chủ tính và ghi số phạt từ quy định hiện hành. |
| GL-17        | `bookCopyService.js`, `bookCopyController.js` và `copy-form.ejs` chặn sửa mã vạch khi cuốn đang mượn và giải thích tại form. Mã vẫn đổi được sau khi trả.                                                                                                      |
| GL-09, GL-18 | `statisticsRepository.js` phân loại theo ngày trả và hạn trả. `statistics/index.ejs`, README và báo cáo Sprint 4 dùng cụm “Tiền phạt đã ghi nhận”. Giữ nguyên giá trị phạt lịch sử.                                                                            |

Không cần migration. Bổ sung ca kiểm thử đổi đơn giá, qua nửa đêm, mã vạch đang mượn và dữ liệu lịch sử. Bộ kiểm thử tập trung trên bốn file đạt 19/19.
