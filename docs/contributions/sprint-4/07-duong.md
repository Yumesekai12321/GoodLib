# GoodLib · Báo cáo cá nhân · Nguyễn Nam Dương · Sprint 4

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11 kết hợp các hạng mục bổ sung Sprint 4.

## Tham khảo

**Phân công tham khảo** **S4-05** · Chuẩn bị dữ liệu mẫu, kịch bản demo Sprint 4 và bằng chứng kiểm thử.

[Báo cáo tổng hợp Sprint 4](../../sprint-4-report.md)

## Phần thành viên tự ghi

| Mã WBS | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Minh chứng                                                                                                                                                         | Trạng thái                                            |
| ------ | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| S4-05  | 07/12/2026      | Bổ sung tài khoản Quản trị `goodlib-admin`, dữ liệu độc giả phạt quá hạn `E2EFINE` và bạn đọc đặt mượn `E2ERESERVE` (`goodlib-reserve-reader`) trong `e2e-server.js` không làm ảnh hưởng các ca E2E hiện có; xây dựng kịch bản demo 6 bước Sprint 4 trong `README.md` và thiết lập xuất ảnh chụp màn hình Chromium (`loans-return-fine.png`, `statistics-mobile.png`, `reader-reservations.png`, `staff-reservations.png`) tự động vào thư mục `artifacts/` khi chạy `npm run test:e2e`. | [Fixture E2E](../../../tests/fixtures/e2e-server.js) · [Kịch bản demo Sprint 4](../../../README.md#sprint-4) · [E2E Sprint 4](../../../tests/e2e/sprint4.spec.js). | Đã hoàn thành và tái hiện thành công trên Playwright. |
