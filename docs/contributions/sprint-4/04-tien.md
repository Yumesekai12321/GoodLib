# GoodLib · Báo cáo cá nhân · Nguyễn Ngọc Tiến · Sprint 4

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11 kết hợp các hạng mục bổ sung Sprint 4.

## Tham khảo

**Phân công tham khảo** **S4-08** · Tính tiền phạt khi trả sách quá hạn (tạm tính, chốt giao dịch và bảo toàn lịch sử).

[Báo cáo tổng hợp Sprint 4](../../sprint-4-report.md)

## Phần thành viên tự ghi

| Mã WBS | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                                                                                                                                                                                                                                                                                                                                      | Minh chứng                                                                                                                                                                                                                            | Trạng thái                                             |
| ------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| S4-08  | 05/12/2026      | Xây dựng hàm tính số ngày trễ lịch địa phương (`diffCalendarDays`), tính phạt áp dụng đơn giá/ngày và mức trần tối đa (`calculateOverdueFine`, `formatVnd`), hiển thị phạt tạm tính trên các màn hình theo dõi và xem trước/chốt giao dịch `overdue_days`, `fine_amount`, `fine_rate_applied` khi trả sách trong `loanService.js` và `loanRepository.js`; kiểm tra trả lặp `409` không sửa tiền phạt và bảo toàn số tiền đã chốt khi quy định đổi. | [Hàm tính phạt](../../../src/utils/fine.js) · [Loan Service](../../../src/services/loanService.js) · [Loan Repository](../../../src/repositories/loanRepository.js) · [Kiểm thử tiền phạt](../../../tests/integration/fines.test.js). | Đã hoàn thành và đạt toàn bộ ca kiểm thử tích hợp/E2E. |
