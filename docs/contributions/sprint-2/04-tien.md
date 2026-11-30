# GoodLib · Báo cáo cá nhân · Nguyễn Ngọc Tiến · Sprint 2

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11. Kế hoạch hiện hành dùng mã `TV1`–`TV8`. Bảng đối chiếu các mã
này với tên thành viên còn chờ nhóm xác nhận.

## Tham khảo

**Phân công tham khảo** **S2-02** · Cơ sở dữ liệu và CRUD độc giả.

[Báo cáo tổng hợp Sprint 2](../../sprint-2-report.md)

## Phần thành viên tự ghi

| Mã WBS      | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                           | Minh chứng                                                                                                                                                                        | Trạng thái                                            |
| ----------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 2.4 · US-04 | 29/11/2026      | Kết quả nhóm có bảng độc giả và luồng thêm, sửa, tìm kiếm, xóa mềm. Kiểm thử kiểm tra mã thẻ trùng và từ chối xóa thẻ còn lượt mượn mở. | [Migration](../../../db/migrations/002_readers_loans.sql) · [Repository](../../../src/repositories/readerRepository.js) · [Kiểm thử](../../../tests/integration/readers.test.js). | Đầu ra đã kiểm thử. Chưa có commit Sprint 2 của Tiến. |
