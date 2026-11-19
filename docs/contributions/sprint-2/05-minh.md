# GoodLib · Báo cáo cá nhân · Bùi Quang Minh · Sprint 2

## Phạm vi phụ trách

Mở rộng tìm kiếm danh mục theo tên, tác giả, mã đầu sách và ISBN kèm chuẩn hóa tiếng Việt và benchmark.
[Báo cáo tổng hợp Sprint 2](../../sprint-2-report.md)

## Kết quả thực hiện

| Mã WBS      | Ngày hoàn thành | Nội dung thực hiện và kết quả                                                                                              | Minh chứng                                                                                             | Trạng thái |
| ----------- | --------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------- |
| 2.5 · US-09 | 19/11/2026      | Triển khai tìm kiếm theo mã, tên, tác giả, ISBN (chuẩn hóa NFC và bỏ dấu gạch ngang ISBN) và benchmark tốc độ dưới 2 giây. | `src/repositories/bookSearchRepository.js` · `src/utils/normalize.js` · `scripts/benchmark-search.js`. | Hoàn thành |
