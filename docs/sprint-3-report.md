# GoodLib · Báo cáo Sprint 3

**Kế hoạch 30/11–13/12/2026.** Ngày ghi nhận kỹ thuật **29/11/2026**,
trước ngày bắt đầu theo kế hoạch. Phạm vi theo ô `M9` và vùng `D28:M37`,
tab `Agile Project Plan - BLANK` của `Kế hoạch dự án Agile - Quản lý Thư viện (1).xlsx`.

## Mục tiêu và kết quả

Thủ thư lập phiếu mượn một hoặc nhiều bản, trả riêng từng bản, gia hạn một
lần và theo dõi quá hạn. Bạn đọc xem hạn trả và lịch sử của hồ sơ mình.
Bản kỹ thuật đã chạy kiểm thử tại workspace.
[Đặc tả](../specs/001-circulation-and-access/spec.md) · [Backlog](../specs/001-circulation-and-access/tasks.md#sprint-3) · [Kịch bản demo](../README.md#sprint-3)

## Nghiệm thu theo WBS

| WBS             | Kết quả và bằng chứng                                                                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **3.1**         | SRS mô tả sáu bước mượn và ngoại lệ theo slide 10. Backlog và tiêu chí sẵn sàng để nhóm dùng khi Planning.                                                                                                                                                                     |
| **3.2 · US-01** | Quét thẻ và mã bản để lập phiếu. Hạn 14 ngày lịch. Chặn khi có bản quá hạn hoặc phiếu làm tổng số bản chưa trả vượt 5. Sai một mã thì cả phiếu bị từ chối. [Luật mượn](../tests/integration/loans.test.js) · [Phiếu nhiều bản](../tests/integration/loan-slips.test.js)        |
| **3.3 · US-06** | Tra theo mã vạch, ghi ngày trả và hoàn kho đúng bản. Trả một chi tiết giữ trạng thái các chi tiết khác. Hai yêu cầu trả đồng thời chỉ hoàn kho một lần. [Kiểm thử trả](../tests/integration/loans.test.js) · [Quét để trả](../tests/e2e/circulation.spec.js)                   |
| **3.4 · US-07** | Gia hạn tối đa một lần, cộng 14 ngày lịch từ hạn hiện tại nếu bản còn trong hạn. Lần hai bị từ chối, hạn giữ nguyên. [BR-02](../tests/integration/loans.test.js)                                                                                                               |
| **3.5 · US-08** | Nhật ký ghi người, giờ UTC và bản sách. Bạn đọc chỉ thấy lượt của hồ sơ mình. [Nhật ký khi thao tác](../tests/e2e/circulation.spec.js) · [Kiểm thử lịch sử riêng](../tests/integration/reader-portal.test.js)                                                                  |
| **3.6**         | Từ màn hình Mượn trả, mở Mượn sách rồi quét thẻ và bản, tổng ba thao tác chính. Quét mã trả và xác nhận gồm hai thao tác chính. Chromium kiểm thử bàn phím. [Luồng quét](../tests/e2e/circulation.spec.js)                                                                     |
| **3.7**         | Hiển thị lượt chưa trả đã qua hạn, kèm số ngày trễ. Lượt đến hạn hôm nay vẫn trong hạn. [Kiểm thử quá hạn](../tests/integration/loans.test.js)                                                                                                                                 |
| **3.8**         | Bản thứ năm được mượn, bản thứ sáu bị chặn, người có bản quá hạn bị từ chối. Hệ thống đếm bản mở từ SQLite. Gửi trường đếm `-1` nhận 422 và không tạo phiếu. [Ca biên và quá hạn](../tests/integration/loans.test.js) · [Đầu vào sai](../tests/integration/loan-slips.test.js) |
| **3.9**         | Hồi quy Sprint 1 và 2 đạt trên workspace. Sprint Review, Retrospective và tích hợp `develop` còn mở.                                                                                                                                                                           |

## Kết quả kiểm thử và nâng cấp dữ liệu

Suite trên workspace tích hợp Sprint 2 và 3 đạt **71/71 ca tích hợp, 9/9 ca
Chromium và 12/12 bước hồi quy** trên Windows 11 và Ubuntu 24.04 chạy trong
Docker, cùng Node.js 24.22.3. `npm ci`, lint, kiểm tra định dạng và smoke
test đều đạt. Log Ubuntu ở `artifacts/verification-sprint-2-3-ubuntu.log`.
Thử máy quét vật lý còn mở.

Migration 004 tạo mã bản cho tồn hiện có. Lượt đã trả từ dữ liệu cũ dùng bản
tham chiếu vì chưa lưu mã vạch. Migration 005 giữ tài khoản và phiên cũ khi
bổ sung vai trò Bạn đọc. Migration 006 đặt mỗi
lượt cũ vào một phiếu riêng và giữ định danh lượt cùng người lập theo nhật ký
nếu có. Đầu sách đang hoạt động trên 100.000 bản hoặc có tồn lệch sẽ dừng
nâng cấp để đối chiếu. Độc giả có từ trước hơn 5 bản chưa trả vẫn trả được,
còn mượn mới bị chặn. Audit kiểm tra phiếu rỗng và chi tiết lệch ngày hoặc
độc giả. [Hướng dẫn nâng cấp](../README.md#nâng-cấp-và-bàn-giao)

Codex triển khai, rà soát và chạy các kiểm tra kỹ thuật ghi trong báo cáo này.

## Review và Retrospective

Nhóm có thể demo mượn hai bản cùng phiếu, gia hạn một bản, trả riêng một bản
và xem lịch sử bằng tài khoản Bạn đọc. Quyết định về tích hợp `develop` và
phản hồi Review còn chờ nhóm. Sau Retrospective, ghi hành động cải tiến, người
phụ trách và hạn kiểm lại. [Scrum Guide](https://scrumguides.org/scrum-guide.html#sprint-retrospective)
