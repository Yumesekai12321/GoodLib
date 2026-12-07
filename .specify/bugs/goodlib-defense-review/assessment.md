# Rà soát GoodLib trước bảo vệ

- Mã đợt rà soát: `goodlib-defense-review`
- Ngày: 07/12/2026, giờ Việt Nam
- Mốc đối chiếu: `origin/main` và bản trên máy cùng ở `2718f3c7904633582f52db5d1d9a8e46d9612bd2`.
- Đầu vào: `GoodLib_Ra_soat_va_de_xuat_sua_doi.docx` do người dùng gửi. Mã GL-01–15 lấy từ tài liệu, mã GL-16–18 do đợt rà soát này đề xuất.
- Trạng thái: kế hoạch chờ duyệt. Đánh giá dựa trên mã nguồn, HTTP và Chromium với SQLite thử nghiệm.

## Kết quả đối chiếu tài liệu góp ý

| Mã | Nhận định trên bản đã rà |
| --- | --- |
| GL-01 | **P0, tái hiện.** A giữ bản cuối. B vẫn mượn thành công qua chọn sách, quét mã hoặc phiếu nhiều bản (HTTP 303); A xác nhận sau đó nhận 409 và lượt giữ vẫn chờ. `src/services/loanService.js:39`, `src/services/reservationService.js:89`. |
| GL-02 | **P0, tái hiện.** Đặt hạn mức 2, độc giả đang mượn 1 và giữ 1 nhưng vẫn mượn được thêm 1. Xác nhận lượt giữ sau đó bị từ chối. `src/services/loanService.js:54`, `src/services/reservationService.js:38`. |
| GL-03 | **P0, tái hiện.** Giảm tổng xuống 0, xóa mềm bản cuối, xóa mềm đầu sách hoặc độc giả đều có thể để lượt giữ còn hiệu lực ở trạng thái chờ. Audit hiện vẫn báo đạt vì chưa kiểm tra tồn đáp ứng lượt giữ hoặc đối tượng đã lưu trữ của lượt giữ đang hiệu lực. `src/services/updateBook.js:15`, `src/services/archiveBook.js:4`, `src/services/bookCopyService.js:69`, `src/services/readerService.js:52`, `src/repositories/inventoryRepository.js:106`. |
| GL-04 | **Cần duyệt quy tắc.** SRS Sprint 2–3 ghi 5 bản, 14 ngày và mô hình bản vật lý; Sprint 4 cho phép cấu hình. Test hiện hành xác nhận mã đầu sách có thể đổi. Không có cơ sở đổi mặc định về 10 bản/4 tháng chỉ từ tài liệu cũ. |
| GL-05, GL-08 | **Đề xuất UX có bằng chứng.** Chromium: tài khoản B thấy số còn 1 và nhãn “Còn sách” dù A đã giữ bản cuối, dòng đó không có nút đặt. Sáu màn hình nghiệp vụ đã kiểm tra ở 320, 390 và 1280 px không làm tràn ngang toàn trang trong dữ liệu thử. Dùng kết quả này làm mốc hồi quy khi thay bố cục. |
| GL-06, GL-07 | **Đề xuất UX.** Danh mục đã có tìm theo mã, tên, tác giả, ISBN và phân trang. Mượn theo mã và mượn nhiều bản đã có. Ưu tiên cải thiện các luồng đang dùng: nhìn thấy giới hạn và số khả dụng, giữ dữ liệu khi lỗi, hiển thị bản nhập sai. Lọc, trang hồ sơ/chi tiết và thay đổi rộng luồng lập phiếu là phần mở rộng. |
| GL-09 | **P1, xác nhận từ mã và giao diện.** Thống kê cộng tiền phạt đã ghi vào lượt trả, nhãn lại ghi “đã thu”. Chưa có nghiệp vụ xác nhận khoản đã thanh toán. `src/repositories/statisticsRepository.js:34`, `src/views/statistics/index.ejs:38`. |
| GL-10–12, GL-15 | Giữ trong đợt nghiệm thu: bổ sung hồi quy liên luồng, chạy thử độc lập, review và cập nhật các tài liệu thật sự dùng cho bảo vệ. |
| GL-13, GL-14 | Để sau bảo vệ: bộ lọc/xu hướng thống kê và cấp tài khoản qua giao diện. |

## Phát hiện bổ sung

| Mã | Bằng chứng | Sửa đề xuất |
| --- | --- | --- |
| GL-16 — Tiền phạt đổi giữa xem trước và xác nhận | Hiển thị 6.000 đ cho lượt trễ 3 ngày. Sau khi Quản trị viên đổi đơn giá từ 2.000 lên 4.000 đ/ngày, xác nhận trên màn hình cũ vẫn thành công và chốt 12.000 đ. `src/controllers/loanController.js:241`, `src/services/loanService.js:205`. | Khi số tiền hoặc số ngày trễ thay đổi, hiển thị số mới và yêu cầu xác nhận lại. Tính và kiểm tra ở server trong giao dịch, không tin giá trị hiển thị do trình duyệt gửi. Kiểm tra ca đổi đơn giá và ca qua ngày. |
| GL-17 — Đổi mã vạch khi bản đang được mượn | Sửa mã vạch thành công. Sau đó tra trả bằng mã trước khi sửa trả 404, mã mới tìm được lượt mượn. `src/services/bookCopyService.js:62`, `src/repositories/loanRepository.js:21`. | Chặn đổi mã vạch của bản có lượt mở và giải thích lý do tại form. Thử cả gửi form lẫn thao tác trả theo mã ban đầu, rồi kiểm tra có thể sửa sau khi trả nếu nhóm giữ quy tắc cho phép sửa. |
| GL-18 — Thống kê sai lượt trả trễ từ dữ liệu trước Sprint 4 | Nâng cấp dữ liệu thử với hạn 15/11 và trả ngày 20/11. Dashboard báo 0 trả quá hạn và 1 trả đúng hạn vì migration để `overdue_days = 0`. `db/migrations/007_policies_and_fines.sql:18`, `src/repositories/statisticsRepository.js:33`. | Phân loại bằng ngày trả và hạn thực tế. Giữ nguyên tiền phạt đã ghi nhận, không truy thu hoặc tính thêm tiền phạt cho lượt cũ. Thử fixture nâng cấp có lượt trả đúng hạn và trả trễ. |

## Phạm vi đề xuất để duyệt

1. **Đặt mượn, tồn và hạn mức – GL-01–04.** Mỗi lượt giữ còn hiệu lực bảo đảm một bản rảnh của đầu sách và chiếm một chỗ trong hạn mức. Giữ nguyên `available_quantity = tổng - lượt chưa trả`. Tính số có thể mượn bằng số còn trừ lượt giữ còn hiệu lực. Mượn lẻ, quét mã và phiếu nhiều bản cùng kiểm tra; phiếu nhiều bản phải cộng số bản được chọn theo từng đầu sách trước khi quyết định. Xác nhận đặt mượn chuyển đúng một lượt giữ thành một lượt mượn trong cùng giao dịch, trừ đúng bản và không tăng tổng số chỗ dùng. Hủy, từ chối hoặc hết hạn giải phóng chỗ giữ, không tăng tồn vật lý. Chặn giảm tồn/lưu trữ khi làm mất khả năng phục vụ lượt giữ và chỉ rõ cách xử lý. Audit cần phát hiện tồn khả dụng âm và lượt giữ hiệu lực trỏ đến sách hoặc độc giả đã lưu trữ; báo tình trạng có sẵn để nhóm quyết định cách xử lý.
2. **Tính tiền, mã vạch và thống kê – GL-09, GL-16–18.** Sửa nhãn thành “Tiền phạt đã ghi nhận”, xác nhận lại nếu số phạt thay đổi, giữ mã vạch ổn định trong lúc đang mượn và thống kê theo ngày thực tế với lượt trả cũ.
3. **Giao diện phục vụ demo – phần gọn của GL-05–08.** Làm tiêu đề nghiệp vụ ngắn, nhóm điều hướng theo vai trò, phân biệt “Còn trong kho” và “Có thể mượn”, hiển thị lý do nút bị vô hiệu hoặc giao dịch bị từ chối. Giữ thông tin người dùng đã nhập khi sửa lỗi. Sidebar lớn, trang hồ sơ mới và làm lại màn hình lập phiếu đưa sau buổi bảo vệ nếu chưa có thời gian thử lại trên desktop và mobile.
4. **Nghiệm thu – GL-10–12, GL-15.** Hồi quy T01–T07 trong tài liệu và GL-16–18. Ưu tiên tranh bản cuối với hai kết nối, nhập nhiều bản cùng một đầu sách, hết hạn đúng mốc, xác nhận/hủy hai lần, giảm hạn mức, dữ liệu có từ trước migration và các quyền truy cập. Chạy lint, format, integration, Playwright, smoke, acceptance và audit trên DB thử. Chạy kịch bản ba vai trò trên máy trình chiếu.

## Các quyết định nhóm cần chốt

- Đề xuất giữ mặc định 5 bản/14 ngày và mô hình từng bản theo SRS hiện hành. Giữ mỗi lượt đặt cho sách còn khả dụng; hàng chờ khi hết sách là quy tắc khác, chỉ đưa vào khi có nhu cầu được duyệt.
- Đề xuất lượt giữ hợp lệ vẫn được chuyển thành lượt mượn khi Quản trị viên giảm hạn mức sau lúc đặt, nếu việc này không tạo thêm chỗ sử dụng và các điều kiện hiện hành khác vẫn đạt. Chặn lượt mới cho đến khi tổng số trở về giới hạn.
- Chốt với nhóm có khóa mã đầu sách sau khi tạo hay giữ cách đang chạy. Đây là quy tắc độc lập với việc chặn đổi mã vạch của bản đang mượn. Nếu chọn khóa, cập nhật cả form, server và test.

## Lịch đề xuất trước ngày 15/12

| Mốc | Việc và đầu ra |
| --- | --- |
| Tối 08/12 | Minh, Khánh, Huy báo cáo chạy thử. Hoàng điều phối chốt quy tắc, phạm vi và người làm. |
| 09–10/12 | Sơn, Tiến và Khánh phối hợp sửa tồn, hạn mức và luồng giữ; Huy khóa các ca hồi quy. Minh sửa nhãn và thống kê nếu chủ nhóm duyệt. Hoàng, Đạt, Tiến hoàn thành bản slide đầu tiên trong ngày 10/12. |
| 11/12 | Đạt review thay đổi; Huy chạy lại các bộ test; Dương tập luồng demo và chuẩn bị DB/tài khoản mẫu trên máy trình chiếu. |
| Tối 12/12 | Sơn, Dương trình bày và demo thử cả bài. |
| 13–14/12 | Sửa vấn đề ảnh hưởng buổi bảo vệ, chạy lại kịch bản, chốt commit và ảnh dự phòng. |
| 15/12 | Bảo vệ và trình bày sản phẩm. |

## Kiểm tra trên Windows ngày 07/12

- Lint và kiểm tra định dạng đạt. Tích hợp 87/87, Playwright 13/13, smoke đạt, nghiệm thu danh mục 12/12. Bước AC-12 gọi audit trên DB thử và đạt.
- Các ca tái hiện bổ sung dùng SQLite trong bộ nhớ và ứng dụng HTTP cục bộ. Mã 303 trong các ca trên cho thấy thao tác hiện tại được chấp nhận; lỗi nằm ở kết quả nghiệp vụ, dù các bộ test sẵn có vẫn đạt.
- Không cập nhật source, SQLite của người dùng, hoặc nhánh trên GitHub. File này là bản rà soát và kế hoạch chờ duyệt.
