# Đánh giá tác động của bốn lỗi GoodLib

- **Mã** `goodlib-followup-impact`
- **Ngày** 07/12/2026, giờ Việt Nam
- **Nguồn** Bốn lỗi phát hiện khi rà soát bản local sau đợt 3
- **Kết luận** Cả bốn lỗi tái hiện được
- **Mức độ chung** Cao vì có ca ghi sai tồn kho, hạn trả, tiền phạt hoặc số lượt mượn

## Phạm vi kiểm thử

Dùng Chromium với tài khoản Quản trị viên và Thủ thư, hai tab độc lập và SQLite thử nghiệm. Chạy thêm HTTP qua các tuyến mượn theo mã và mượn nhiều bản. Đối chiếu phản hồi, trạng thái hiển thị, dữ liệu SQLite, thống kê và kiểm tra nhất quán tồn kho. Kịch bản gửi lại yêu cầu dùng nguyên dữ liệu của biểu mẫu đã gửi để mô phỏng việc gửi lại sau khi lần đầu đã được xử lý. Tần suất gặp trong sử dụng nhóm chưa được đo.

## Kết quả và tác động

### 1. Sửa đầu sách từ biểu mẫu cũ làm thay đổi tồn kho

- **Mức độ cao.** Mở biểu mẫu khi tổng là 1, sau đó thêm một bản từ tài khoản khác. Đổi riêng tên sách trên biểu mẫu cũ rồi lưu. Máy chủ trả 303 và lưu trữ mã vạch vừa thêm. Tổng số bản giảm từ 2 còn 1. Khi đang có một lượt giữ, số bản có thể mượn giảm từ 1 còn 0.
- Lượt giữ đang có vẫn hợp lệ. Khi cả hai bản đều đã được giữ, phép giảm tồn bị chặn với 409 và tổng vẫn là 2.
- Kiểm tra nhất quán tồn kho đạt vì tổng, số bản hoạt động và lượt giữ vẫn khớp trong cơ sở dữ liệu. Kiểm tra này không xác định được ý định của người chỉ sửa tên sách.
- **Nguồn** `src/controllers/bookController.js:38`, `src/services/updateBook.js:23`, `src/repositories/bookCopyRepository.js:23`.

### 2. Hạn trả thay đổi giữa xem trước và xác nhận

- **Mức độ cao.** Biểu mẫu cho mượn hiển thị hạn 21/12, sau đó quản trị viên giảm số ngày mượn từ 14 xuống 7. Khi thủ thư xác nhận, hệ thống lưu hạn 14/12. Trả ngày 15/12 ghi trễ 1 ngày và 2.000 đồng vào khoản phạt đã ghi nhận. Mượn thủ công, quét mã và mượn nhiều bản đều tái hiện việc ghi hạn khác bản xem trước.
- Gia hạn có cùng vấn đề. Hạn hiển thị 04/01 nhưng lưu thành 28/12 sau khi đổi số ngày gia hạn. Khi cho phép tối đa hai lần gia hạn, hai tab cùng hiển thị hạn 28/12 đều xác nhận thành công, hạn cuối thành 04/01 và dùng hết hai lần. Trường hợp chỉ còn một lần gia hạn, yêu cầu thứ hai bị chặn.
- **Nguồn** `src/controllers/loanController.js`, `src/services/loanService.js:53`, `src/services/loanService.js:254`, `src/views/loans/renew.ejs`.

### 3. Gửi lại biểu mẫu chọn sách có thể tạo thêm phiếu

- **Mức độ cao về tác động.** Cùng dữ liệu chọn độc giả và đầu sách được gửi hai lần khi còn tồn và còn hạn mức. Hai phản hồi 303 tạo hai phiếu, gắn hai bản khác nhau. Tồn giảm 2 → 1 → 0. Thống kê tăng hai lượt đang mở. Với hạn mức 2, độc giả bị chặn khi mượn đầu sách khác.
- Bản được ghi nhận ở phiếu thứ hai có thể vẫn nằm trên kệ. Kiểm tra nhất quán tồn kho vẫn đạt vì dữ liệu ghi nhận hai giao dịch hợp lệ về mặt ràng buộc.
- Khi gửi lại cùng mã vạch qua mượn lẻ hoặc mượn nhiều bản, yêu cầu thứ hai trả 409 và chỉ có một lượt mượn. Đã xác nhận lỗi tạo trùng ở luồng chọn sách thủ công. Tình huống cần lần gửi đầu đã thành công rồi có lần gửi lại.
- **Nguồn** `src/controllers/loanController.js:205`, `src/services/loanService.js:53`, `src/views/loans/form.ejs`.

### 4. Mã vạch chưa đăng ký làm mất biểu mẫu xác nhận đặt mượn

- **Mức độ thấp.** Nhập mã không tồn tại nhận trang lỗi 404 và phải mở lại biểu mẫu. Yêu cầu vẫn chờ, tồn kho không giảm, phiếu chưa được tạo. Nhập mã đúng sau khi mở lại hoàn tất được giao dịch.
- Mã có tồn tại nhưng thuộc đầu sách khác trả 409 ngay trên biểu mẫu, vẫn giữ thông tin đã nhập.
- **Nguồn** `src/controllers/reservationController.js:70`, `src/services/loanService.js:31`.

## Hướng sửa để duyệt

1. Chặn lưu từ phiên bản đầu sách cũ nếu thông tin hoặc tồn đã đổi. Đọc và so sánh phiên bản ngay trong giao dịch cập nhật. Hiện dữ liệu mới khi cần xác nhận lại. Bổ sung ca thay đổi bản sách giữa lúc mở form và khi lưu.
2. Khi xác nhận mượn và gia hạn, đối chiếu hạn đã hiển thị với hạn tính tại thời điểm ghi. Với gia hạn, đối chiếu cả hạn hiện tại và số lần đã dùng để lần xác nhận thứ hai từ tab cũ không tiêu thêm lượt. Kiểm thử đổi quy định, qua ngày và hai tab.
3. Gắn mã duy nhất với mỗi lần lập phiếu thủ công và ghi nhận cùng giao dịch tạo phiếu. Khi nhận lại cùng thao tác, trả lại phiếu đã lập. Hai lần mượn có chủ đích vẫn tạo hai phiếu riêng. Kiểm thử gửi lại cùng biểu mẫu, kể cả khi yêu cầu đến sát nhau.
4. Đưa lỗi mã vạch về biểu mẫu xác nhận và giữ dữ liệu đã nhập. Giữ trang 404 khi chính yêu cầu đặt mượn không tồn tại.

## Quyết định còn mở

- Nhóm duyệt thứ tự đưa ba thay đổi ảnh hưởng dữ liệu vào đợt sửa.
- Thiết kế chống gửi lại cần chốt cách lưu dấu xác nhận bền vững trước khi quyết định có cần migration hay không.
