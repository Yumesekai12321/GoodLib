# GoodLib · Báo cáo cá nhân · Nguyễn Văn Sơn · Sprint 4

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11 kết hợp các hạng mục bổ sung Sprint 4.

## Tham khảo

**Phân công tham khảo** **S4-07** · Cấu hình quy định mượn trả cho Quản trị viên (`/settings`, phân quyền `ADMIN`).

[Báo cáo tổng hợp Sprint 4](../../sprint-4-report.md)

## Phần thành viên tự ghi

| Mã WBS | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                                                                                                                                                                                                                                                                                    | Minh chứng                                                                                                                                                                                                                                                     | Trạng thái                                             |
| ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| S4-07  | 05/12/2026      | Tạo migration `007_policies_and_fines.sql` và `008_reservations.sql` với bảng cấu hình `circulation_policies` (gồm hạn mức mượn/gia hạn, đơn giá phạt và thời gian giữ đặt mượn `reservation_hold_hours`), validator Zod (`policySchemas.js`), `policyRepository.js`, `policyService.js`, `policyController.js` và route `/settings` khóa cứng chỉ cho `ADMIN` (`403` với `LIBRARIAN`/`READER`). | [Migration 007](../../../db/migrations/007_policies_and_fines.sql) · [Migration 008](../../../db/migrations/008_reservations.sql) · [Policy Service](../../../src/services/policyService.js) · [Kiểm thử quy định](../../../tests/integration/policy.test.js). | Đã hoàn thành và đạt toàn bộ ca kiểm thử tích hợp/E2E. |
