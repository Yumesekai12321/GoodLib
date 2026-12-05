# GoodLib · Báo cáo cá nhân · Bùi Quang Minh · Sprint 4

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11 kết hợp các hạng mục bổ sung Sprint 4.

## Tham khảo

**Phân công tham khảo** **S4-01** · Thống kê cơ bản (số đầu sách, bản sách, độc giả, lượt mượn/quá hạn, đặt mượn chờ, tiền phạt và biểu đồ).

[Báo cáo tổng hợp Sprint 4](../../sprint-4-report.md)

## Phần thành viên tự ghi

| Mã WBS | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                                                                                                                                                                                                                                                                                                                        | Minh chứng                                                                                                                                                                                                                                                                          | Trạng thái                                             |
| ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| S4-01  | 05/12/2026      | Xây dựng `statisticsRepository.js`, `statisticsService.js`, `statisticsController.js`, route `/statistics` và giao diện `statistics/index.ejs`: thống kê đầu sách hoạt động/lưu trữ, bản sách còn/đang mượn, độc giả, lượt mượn/quá hạn/gia hạn, số yêu cầu đặt mượn đang chờ xác nhận, tiền phạt đã thu và tạm tính, biểu đồ SVG trạng thái lượt mượn, top 5 sách mượn nhiều, phân bổ thể loại và danh sách 5 lượt quá hạn ưu tiên. | [Statistics Repository](../../../src/repositories/statisticsRepository.js) · [Statistics Service](../../../src/services/statisticsService.js) · [Giao diện thống kê](../../../src/views/statistics/index.ejs) · [Kiểm thử thống kê](../../../tests/integration/statistics.test.js). | Đã hoàn thành và đạt toàn bộ ca kiểm thử tích hợp/E2E. |
