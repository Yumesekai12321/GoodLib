# GoodLib · Báo cáo cá nhân · Nguyễn Văn Sơn · Sprint 3

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11. Kế hoạch hiện hành dùng mã `TV1`–`TV8`. Bảng đối chiếu các mã
này với tên thành viên còn chờ nhóm xác nhận.

## Tham khảo

**Phân công tham khảo** **S3-03** · Đăng nhập và phân quyền. Phần này thuộc Sprint 2 ở kế hoạch đang áp dụng.

[Báo cáo tổng hợp Sprint 3](../../sprint-3-report.md)

## Phần thành viên tự ghi

| Mã WBS              | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                                   | Minh chứng                                                                                                                           | Trạng thái                                                               |
| ------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| S3-03 (kế hoạch cũ) | 29/11/2026      | Đăng nhập và phân quyền chuyển sang WBS 2.2 của Sprint 2 hiện hành. Repo có ba vai trò, lưu phiên SQLite và kiểm thử quyền phía máy chủ.        | [Nghiệm thu Sprint 2](../../sprint-2-report.md#nghiệm-thu-theo-wbs) · [Kiểm thử đăng nhập](../../../tests/integration/auth.test.js). | Đầu ra được ghi ở Sprint 2. Chưa có bằng chứng cá nhân cho hạng mục này. |
| 3.2, 3.3            | 29/11/2026      | Kết quả nhóm có phiếu nhiều bản, giao dịch ghi phiếu và hoàn kho khi trả từng bản. Phạm vi tương ứng S2-04 và S2-06 của kế hoạch cũ có tên Sơn. | [Dịch vụ mượn trả](../../../src/services/loanService.js) · [Kiểm thử phiếu](../../../tests/integration/loan-slips.test.js).          | Đã nghiệm thu cấp nhóm. Chưa có commit Sprint 3 của Sơn.                 |
