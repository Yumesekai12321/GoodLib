# Đặc tả danh mục và mượn trả Sprint 2–3

**Nguồn nghiệp vụ** là bảng `Kế hoạch dự án Agile - Quản lý Thư viện (1).xlsx`,
tab `Agile Project Plan - BLANK`, vùng `D19:M37`. Tab `Agile Project Plan`
là ví dụ mẫu năm 2022. Nhóm yêu cầu ưu tiên bảng đã điền và giao quyền chọn
chi tiết còn thiếu ngày 29/11/2026.

## Quyết định áp dụng

| Nguồn                  | Quy tắc triển khai                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `E21:M21`, `E33:M33`   | Ba vai trò ADMIN, LIBRARIAN, READER. Mỗi tài khoản Bạn đọc liên kết một hồ sơ. Bạn đọc tra cứu danh mục và chỉ xem lịch sử của mình.                                       |
| `E22:M24`              | Quản lý đầu sách, các bản sách có mã riêng và độc giả có mã thẻ. Tìm chứa theo tên, tác giả hoặc ISBN, đồng thời giữ tra cứu theo mã sẵn có.                               |
| `M9`, `E30:M30`, `M36` | Một độc giả có nhiều phiếu. Mỗi phiếu có một hoặc nhiều chi tiết bản sách. Tối đa 5 bản đang mượn và từ chối người có lượt quá hạn. Hạn trả theo lịch thư viện là 14 ngày. |
| `E32:M32`              | Gia hạn tối đa một lần. Chi tiết được giao quyết định là cộng 14 ngày lịch từ hạn hiện tại cho lượt đang mở và chưa quá hạn. Đến hạn hôm nay vẫn được gia hạn.             |
| `M31`, `M33`, `M35`    | Trả giải phóng đúng bản sách. Sự kiện lưu người thực hiện, thời điểm và liên kết tới bản sách. Danh sách quá hạn hiển thị số ngày trễ.                                     |

Giữ thông tin lịch sử đã ghi, kể cả hạn cũ nếu có dữ liệu từ bản thử nghiệm.
Sau khi đổi giới hạn, lượt đang mở vốn đã vượt 5 vẫn được trả, còn mượn thêm bị
chặn. Phạt, đặt trước và quản trị luật thuộc Sprint 4.

## Kịch bản và tiêu chí

- **US-02** ADMIN và LIBRARIAN thao tác tại khu vực nghiệp vụ. READER vào
  danh mục tra cứu và lịch sử của mình. Request vượt quyền bị chặn tại máy chủ.
- **US-03** Mỗi đầu sách có thể thêm, đổi mã và lưu trữ từng bản. Số bản tổng
  và số còn khớp trạng thái thực. Mã đã lưu trữ vẫn duy nhất.
- **US-04** Thủ thư thêm, sửa, tra cứu theo mã thẻ hoặc họ tên, và xóa mềm
  độc giả không còn lượt mở. Lịch sử còn đọc được sau xóa mềm.
- **US-09** Tìm theo mã, tên, tác giả hoặc ISBN, giữ dấu tiếng Việt và hiển
  thị số bản còn. Mục tiêu phản hồi dưới 2 giây trên cấu hình demo.
- **US-01** Đọc mã thẻ và mã bản sách từ thiết bị nhập bàn phím, kiểm tra
  bản còn, mốc 5 và quá hạn, rồi ghi phiếu và hạn 14 ngày cho từng bản.
  Có thể quét nhanh một bản hoặc nhập nhiều mã cho cùng một phiếu. Nếu một
  mã không hợp lệ, tồn kho và các chi tiết của cả phiếu giữ nguyên.
  Mỗi bản vật lý có tối đa một lượt mở. Chặn tranh bản cuối giữa hai kết nối.
- **US-06** Tra cứu bản đang được mượn và xác nhận trả. Hoàn đúng một bản và
  ghi ngày trả thực tế. Yêu cầu lặp chỉ thành công một lần.
- **US-07** Xem trước hạn, xác nhận gia hạn rồi hiển thị hạn mới. Lần thứ hai,
  lượt đã trả và lượt quá hạn bị từ chối. Gia hạn giữ nguyên số còn.
- **US-08** Bạn đọc xem hạn và lịch sử của mình. Thủ thư xem nhật ký ghi mượn,
  trả, gia hạn cùng người thực hiện, thời điểm, bản sách và hạn trước/sau.
  Mã phiếu liên kết các bản mượn cùng lần. Trả hoặc gia hạn một bản chỉ tác
  động tới chi tiết đó.
- **Quá hạn** Chỉ lấy lượt chưa trả và có hạn trước ngày địa phương hiện tại.
  Số ngày trễ là số ngày lịch từ hạn đến hôm nay.

## Luồng mượn sáu bước

Luồng US-01 bám WBS 3.1 và slide 10 của `Slide_Quan_ly_thu_vien_Blue.pptx`.

1. Thủ thư quét mã thẻ rồi nhập hoặc quét mã bản sách. Với phiếu nhiều bản,
   thủ thư quét lần lượt và chọn **Lập phiếu mượn**.
2. Hệ thống xác nhận thẻ thuộc một hồ sơ độc giả đang hoạt động.
3. Hệ thống kiểm tra từng bản tồn tại, đang hoạt động và còn để mượn.
4. Hệ thống kiểm tra tổng số bản chưa trả sau giao dịch không vượt 5
   (BR-01) và độc giả không còn bản quá hạn (BR-04).
5. Hệ thống lập phiếu, ghi từng chi tiết, cập nhật tồn và lưu sự kiện trong
   một giao dịch SQLite.
6. Màn hình xác nhận hiển thị hạn trả bằng ngày mượn cộng 14 ngày lịch.

Thẻ sai, mã bản sai hoặc trùng, bản hết và vi phạm BR-01/BR-04 đều trả về lý
do để thủ thư xử lý. Khi hết bản, luồng đặt trước thuộc WBS 4.4. Máy chủ đếm
bản chưa trả từ dữ liệu SQLite và từ chối trường số lượng gửi thêm từ form.
