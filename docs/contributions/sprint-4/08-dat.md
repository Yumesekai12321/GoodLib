# GoodLib · Báo cáo cá nhân · Nguyễn Trọng Đạt · Sprint 4

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11 kết hợp các hạng mục bổ sung Sprint 4.

## Tham khảo

**Phân công tham khảo** **S4-04** · Rà soát kỹ thuật, kiểm tra toàn vẹn dữ liệu và cập nhật tài liệu bàn giao cuối kỳ.

[Báo cáo tổng hợp Sprint 4](../../sprint-4-report.md)

## Phần thành viên tự ghi

| Mã WBS | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                                                                                                                                                                                                                                                                                                                   | Minh chứng                                                                                                                                                                                                   | Trạng thái                                       |
| ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| S4-04  | 05/12/2026      | Rà soát kiến trúc route → controller → service → repository cho `/settings`, `/statistics` và luồng đặt mượn (`/reservations`, `/my-reservations`), kiểm tra ràng buộc migration 007–008 trên dữ liệu cũ, bổ sung quy tắc kiểm tra `open_loan_fine` và `reservation_loan_mismatch` trong `inventoryRepository.js` và `stockAudit.js`, kiểm tra tuân thủ CSP/CSRF/RBAC và cập nhật tài liệu nâng cấp/hợp đồng trong `README.md`. | [README](../../../README.md) · [Stock Audit](../../../src/services/stockAudit.js) · [Inventory Repository](../../../src/repositories/inventoryRepository.js) · [Báo cáo Sprint 4](../../sprint-4-report.md). | Đã hoàn thành rà soát và chốt tài liệu bàn giao. |
