# GoodLib · Báo cáo cá nhân · Nguyễn Nam Dương · Sprint 2

Bản ghi tổng hợp từ lịch sử Git, tài liệu và đầu ra của repo để thành viên
đối chiếu. Ngày trong bảng là mốc của minh chứng được dẫn.

Phân công tham khảo lấy từ tab `Ke hoach du an` trong bảng kế hoạch có tên
của Nhóm 11. Kế hoạch hiện hành dùng mã `TV1`–`TV8`. Bảng đối chiếu các mã
này với tên thành viên còn chờ nhóm xác nhận.

## Tham khảo

**Phân công tham khảo** **S2-09** · Kiểm tra kịch bản demo.

[Báo cáo tổng hợp Sprint 2](../../sprint-2-report.md)

## Phần thành viên tự ghi

| Mã WBS | Ngày minh chứng | Việc được ghi nhận và kết quả                                                                                                                                    | Minh chứng                                                                                                    | Trạng thái                                                                   |
| ------ | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 2.8    | 29/11/2026      | Repo có kịch bản demo đăng nhập, quản lý sách và thẻ, rồi tra cứu bằng tài khoản Bạn đọc. Báo cáo nhóm ghi kết quả kiểm thử trên Windows và Ubuntu trong Docker. | [Kịch bản demo](../../../README.md#sprint-2) · [Kết quả kiểm thử](../../sprint-2-report.md#kết-quả-kiểm-thử). | Có kịch bản và số liệu cấp nhóm. Chưa có phiếu chạy Sprint 2 dưới tên Dương. |

## Bổ sung xác minh S2-09 ngày 30/11/2026

Codex thực hiện theo yêu cầu của người dùng để hoàn thiện hồ sơ phần việc của
Dương. Đã bổ sung ca trình duyệt kiểm tra đăng nhập sai, tạo/sửa thẻ, từ chối mã
trùng và tìm lại thẻ. Bộ kiểm thử mượn/trả, gia hạn, phiếu hai bản và lịch sử cũng
được chạy lại trên SQLite tạm.

Kết quả trên Windows với Node 24.22.2 và npm 11.19.1 gồm 71/71 integration,
10/10 Chromium, 12/12 bước nghiệm thu; smoke, lint và format đều đạt.
[Phiếu chạy, bảng kết quả, log và ảnh](07-duong-demo-verification.md).

Lượt kiểm tra này bổ sung bằng chứng kỹ thuật cho S2-09. Người trực tiếp chạy
thủ công, buổi demo, thử máy quét vật lý và quyết định nghiệm thu của nhóm còn
cần xác nhận. Review, Retrospective và tích hợp `develop` vẫn theo trạng thái
trong báo cáo nhóm.
