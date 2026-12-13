# GoodLib

Ứng dụng quản lý thư viện bằng **Node.js 24 / Express / EJS / SQLite**.
Giao diện tiếng Việt, bắt đầu tại <http://127.0.0.1:3000/login>.

## Cài và chạy

### Khởi chạy nhanh 1 lệnh (Khuyên dùng)

Chỉ cần Node.js **24.x**, chạy một lệnh duy nhất (hoặc nhấp đúp `start-goodlib.cmd` trên Windows / chạy `./start-goodlib.sh` trên macOS/Linux):

```powershell
npm ci
npm run start:quick
```

Chế độ tự khởi động lại khi sửa mã nguồn: `npm run dev:quick`.

Lệnh này tự động:

1. Tạo `.env` từ `.env.example` nếu chưa có và tự sinh `SESSION_SECRET` 64 ký tự hex nếu đang trống.
2. Chạy toàn bộ migration SQLite (`db:migrate`) và nạp 6 đầu sách mẫu (`db:seed`) không ghi đè dữ liệu cũ.
3. Nếu DB chưa có tài khoản nào, tự tạo sẵn bộ 3 tài khoản demo (`admin`, `librarian`, `reader` gắn thẻ `DOC01`) và in rõ URL `http://127.0.0.1:3000` cùng thông tin đăng nhập ra terminal.
4. Khởi động máy chủ GoodLib ngay lập tức.

### Quản lý tài khoản trên Web (`/users`, chỉ `ADMIN`)

Sau khi đăng nhập bằng tài khoản **Quản trị viên (`ADMIN`)**, mở mục **Tài khoản** (`/users`) trên thanh điều hướng để:

- Xem danh sách toàn bộ tài khoản, vai trò, thẻ độc giả liên kết và trạng thái hoạt động.
- Tạo mới tài khoản `ADMIN`, `LIBRARIAN`, hoặc `READER` trực tiếp trên giao diện Web (khi tạo `READER`, có thể gắn với thẻ độc giả có sẵn chưa có tài khoản hoặc tạo thẻ độc giả mới nguyên tử trong cùng giao dịch).
- Khóa / mở khóa (`is_active`) tài khoản người dùng; hệ thống chặn tự khóa chính mình và chặn khóa quản trị viên hoạt động cuối cùng.

Lệnh CLI `npm run db:create-user` vẫn hoạt động song song với đầy đủ tương thích ngược.

### Cài đặt thủ công từng bước

#### 1. Kiểm tra môi trường và cài phụ thuộc

Cần Node.js **24.x**, npm và Git. Mở terminal tại thư mục chứa `package.json`.
`npm ci` cài đúng các phiên bản trong `package-lock.json`. SQLite đi cùng
`better-sqlite3`. Để chạy kiểm thử trình duyệt, cài Chromium theo mục [Kiểm tra](#kiểm-tra).

```powershell
node --version
npm --version
npm ci
```

### 2. Chuẩn bị cấu hình

Tạo `.env` khi cài lần đầu. Trên PowerShell chạy lệnh sau. Trên macOS/Linux
dùng `test -f .env || cp .env.example .env`, rồi chạy cùng lệnh Node để sinh khóa.

```powershell
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Dán giá trị vừa sinh vào `SESSION_SECRET` nếu trường này đang trống. Giữ khóa
đã đặt qua các lần khởi động để phiên còn hạn tiếp tục hoạt động. Khi cần DB
demo riêng, đặt `DB_PATH=./data/goodlib-demo.db` trong cấu hình demo trước khi
chạy migration. Giữ `.env` và dữ liệu SQLite ở máy cục bộ.

### 3. Tạo dữ liệu và tài khoản nhân viên

```powershell
npm run db:migrate
npm run db:seed
npm run db:create-user -- thuthu LIBRARIAN
npm run db:create-user -- quantri ADMIN
```

Migration đọc các file SQL theo thứ tự và ghi những phiên bản đã áp dụng.
Seed thêm sáu đầu sách mẫu và sinh bản sách theo số lượng. Mỗi lệnh cấp tài
khoản hỏi mật khẩu riêng trên terminal. Dùng ít nhất 12 ký tự và tối đa 72 byte UTF-8.

### 4. Khởi động và đăng nhập

Chạy `npm start` và mở địa chỉ in trong terminal, mặc định là
<http://127.0.0.1:3000/login>. Thủ thư và Quản trị vào danh mục nghiệp vụ.
Server kiểm tra migration và tồn kho trước khi mở cổng. Dùng `Ctrl+C` để dừng.
`npm run dev` tự tải lại khi sửa mã nguồn.

### 5. Cấp tài khoản Bạn đọc

Mở terminal ở cùng thư mục và dùng cùng cấu hình SQLite với máy chủ. Lệnh dưới
đây sẽ hỏi mật khẩu; nếu `DOC01` chưa có, lệnh hỏi thêm họ tên rồi tạo thẻ và
tài khoản Bạn đọc cùng lúc. Nếu thẻ đã tồn tại, tài khoản được liên kết với thẻ đó.

```powershell
npm run db:create-user -- bandoc READER DOC01
```

Bạn đọc vào `/catalog` để tra cứu và `/my-loans` để xem lịch sử riêng. Mỗi
mã thẻ liên kết tối đa một tài khoản. Nếu đã cấp tài khoản từ trước, dùng lại
tài khoản đó khi khởi động lại ứng dụng.

Giữ file `.npmrc` khi chia sẻ repo. better-sqlite3 13 đã kèm binary Node-API;
cấu hình này bỏ dependency install hooks, tránh npm 11 gọi build native không cần
thiết trên máy chưa có Windows SDK. Khi thêm dependency cần install hook,
cần đánh giá lại cấu hình này và kiểm tra cài mới.

## Tính năng và quy tắc

- Danh sách sách từ SQLite, phân trang 10 đầu sách; thêm, sửa và xóa mềm có xác nhận.
- Mã đầu sách, tên, tác giả, ISBN, thể loại, năm xuất bản, tổng số bản và số còn.
- Mã/tên bắt buộc. Mã được trim, chuyển chữ hoa, dùng 1–32 ký tự `A–Z`, `0–9`, `_`, `-`.
  Mã duy nhất kể cả bản ghi đã xóa mềm. Tác giả/thể loại/năm có thể để trống.
- Năm nếu có là số nguyên 0–9999. Từ **Bản sách**, nhân viên có thể tạo,
  đổi mã và lưu trữ từng bản. Chỉ đổi mã vạch khi bản sách không có lượt mượn đang mở. Có thể chỉnh tổng tới 100.000 bản mỗi đầu sách.
- **Số còn = tổng số bản đang hoạt động − số bản chưa trả**. Server từ chối
  trường `available_quantity` từ form. **Số bản có thể mượn = số còn − số lượt đặt giữ còn hiệu lực**.
  Chỉ giảm tồn hoặc lưu trữ bản rảnh nếu số bản còn lại đủ cho các lượt giữ.
  Đầu sách và độc giả còn lượt giữ không thể được lưu trữ cho đến khi lượt giữ kết thúc.
- Tìm chứa từ khóa theo **mã, tên, tác giả hoặc ISBN**. ISBN bỏ dấu gạch nối
  và khoảng trắng. Tên và tác giả không phân biệt hoa/thường tiếng Việt.
  Chuẩn hóa NFC, giữ dấu; `%` và `_` được tìm như ký tự thường.
- Xóa mềm đặt `is_active=0`, ẩn sách khỏi danh sách và chặn sửa; vẫn giữ bản ghi sau restart.
  Chặn xóa mềm sách và độc giả khi còn lượt chưa trả. Các lượt đã trả vẫn xem
  được trong lịch sử, kể cả khi sách hoặc độc giả đã ẩn.
- Độc giả tìm theo mã hoặc họ tên, giữ dấu tiếng Việt. Một phiếu có thể gồm
  nhiều bản. Hạn mức mặc định là 5 bản, tính chung các bản chưa trả và lượt đặt giữ còn hiệu lực.
  Hạn mượn mặc định là 14 ngày lịch. Người đang có lượt quá hạn phải trả
  sách trước khi mượn thêm.
- Phiếu, từng lượt mượn, số còn và nhật ký được ghi trong cùng giao dịch.
  Cả phiếu bị từ chối nếu một bản không hợp lệ. Trả giải phóng đúng bản một
  lần. Gia hạn một lần, thêm 14 ngày từ hạn hiện tại, cho lượt
  chưa trả và còn trong hạn. Đến hạn hôm nay vẫn được gia hạn.
- Nếu dữ liệu đầu sách hoặc hạn trả đã đổi trong khi mở biểu mẫu, hệ thống hiện dữ liệu mới để xác nhận lại. Gửi lại cùng một lần mượn thủ công sẽ mở phiếu đã lập.
- ADMIN và LIBRARIAN được thao tác danh mục, độc giả, mượn/trả, xử lý yêu cầu đặt mượn (`/reservations`) và xem **Thống kê** (`/statistics`). READER có
  danh mục tra cứu, đặt mượn (`/my-reservations`) và lịch sử mượn riêng. Phiên lưu trong SQLite. Yêu cầu thay
  đổi dữ liệu cần token CSRF.
- **Đặt mượn sách (`/catalog`, `/my-reservations`, `/reservations`)**: Bạn đọc đặt giữ sách đang còn khả dụng từ danh mục; mỗi yêu cầu có hạn giữ cấu hình được (`reservation_hold_hours`, mặc định 24 giờ). Thủ thư hoặc Quản trị viên có thể xác nhận cho mượn bất kỳ lúc nào trước khi hết hạn (tùy chọn quét mã vạch bản sách hoặc tự chọn bản rảnh), hoặc từ chối. Khi xác nhận, hệ thống chuyển đúng một lượt giữ thành một lượt mượn trong cùng giao dịch, kể cả khi hạn mức đã giảm, miễn là vẫn đáp ứng các điều kiện mượn khác. Lượt giữ bị hủy, từ chối hoặc hết hạn sẽ giải phóng một chỗ trong hạn mức và một bản có thể mượn.
- **Quy định mượn trả (`/settings`, chỉ `ADMIN`)**: Quản trị viên cấu hình số bản mượn tối đa (1–50, mặc định 5), số ngày mượn mặc định (1–365, mặc định 14), số lần gia hạn tối đa (0–10, mặc định 1), số ngày cộng thêm khi gia hạn (1–365, mặc định 14), đơn giá phạt quá hạn mỗi ngày (0–1.000.000 VNĐ, mặc định 2.000 VNĐ), mức trần phạt mỗi lượt (0–10.000.000 VNĐ, 0 = không giới hạn, mặc định 200.000 VNĐ) và thời gian giữ đặt mượn (1–168 giờ, mặc định 24 giờ).
- **Tính tiền phạt quá hạn**: Lượt đang mở quá hạn hiển thị tiền phạt tạm tính theo quy định hiện hành. Khi trả sách quá hạn, hệ thống xem trước số ngày trễ và chốt `overdue_days`, `fine_amount`, `fine_rate_applied` trong cùng giao dịch hoàn kho; nếu số ngày trễ hoặc số tiền khác lúc xem trước, thủ thư phải xác nhận lại. Thay đổi quy định sau khi trả không làm lệch tiền phạt đã ghi nhận. Thống kê phân loại trả trễ theo ngày trả và hạn trả, kể cả dữ liệu cũ chưa có trường phạt.
- **Thống kê cơ bản (`/statistics`)**: Tổng hợp chỉ số đầu sách, bản sách, độc giả, lượt mượn/quá hạn, đặt mượn đang chờ, tiền phạt đã ghi nhận và tạm tính; biểu đồ SVG phân bố trạng thái lượt mượn, top đầu sách mượn nhiều, phân bổ theo thể loại và lượt quá hạn cần xử lý.

## Cấu hình

| Biến                    | Mặc định            | Ý nghĩa                                                          |
| ----------------------- | ------------------- | ---------------------------------------------------------------- |
| `HOST`                  | `127.0.0.1`         | Địa chỉ lắng nghe cục bộ                                         |
| `PORT`                  | `3000`              | Cổng 1–65535                                                     |
| `DB_PATH`               | `./data/goodlib.db` | File SQLite cục bộ; đường dẫn tương đối tính từ thư mục dự án    |
| `SESSION_SECRET`        | Bắt buộc            | Khóa ngẫu nhiên dùng ký cookie phiên                             |
| `SESSION_SECURE_COOKIE` | `false`             | Đặt `true` khi phục vụ qua HTTPS; tự bật ở `NODE_ENV=production` |
| `TRUST_LOOPBACK_PROXY`  | `false`             | Chỉ bật khi reverse proxy đáng tin cậy kết nối từ loopback       |

File `.env` được các lệnh `start`, `dev`, `db:*` nạp bằng Node. Không đặt DB đang
ghi trên thư mục mạng. Khi sao lưu đơn giản cho demo: dừng app trước rồi sao chép
file DB; không chỉ sao chép file `.db` trong lúc WAL đang có ghi.

Nếu dùng reverse proxy đáng tin cậy trên loopback, giữ nguyên `Host` công khai
và chuyển tiếp `X-Forwarded-Proto: https` ở frontend HTTPS để trình duyệt gửi
cookie bảo mật và kiểm tra nguồn biểu mẫu khớp với địa chỉ công khai.

## Kiểm tra

```powershell
npm run lint
npm run format:check
npm test
npm run test:smoke
npm run test:acceptance
npx playwright install chromium
npm run test:e2e
npm run db:audit
npm run test:search-performance
```

`db:audit` đọc tồn kho, liên kết và nhật ký, trả exit code 1 khi có bất nhất
dữ liệu. `warnings` ghi độc giả có lượt mở vượt hạn mức hiện hành, đầu sách
không đủ số bản để đáp ứng các lượt giữ hoặc lượt giữ gắn với sách hay độc
giả đã lưu trữ. Với các lượt giữ cũ bị ảnh hưởng, đối chiếu mã trong
`warnings` và xử lý bằng màn hình Đặt mượn. Lệnh audit chỉ đọc dữ liệu.
Các test khác tự dùng DB tạm, tách khỏi `data/goodlib.db`.
Smoke chạy tiến trình thật, đăng nhập, thêm/sửa/xóa mềm và xác minh phiên cùng
dữ liệu qua lần mở lại. `test:acceptance` chạy 12 bước hồi quy danh mục trên DB tạm: cấu hình từ `.env.example`,
migration/seed lặp, CRUD, dữ liệu sai, tìm tiếng Việt, xác nhận xóa, restart và audit.
Kết quả đầu vào/mong đợi/thực tế/Pass–Fail được ghi ở `artifacts/acceptance-*.json`
và `.md`; CI cũng chạy lệnh này trên các máy Windows/Ubuntu độc lập và lưu artifact.
Playwright dùng cổng **3107**, phải đang trống. Trên Linux mới cài dùng
`npx playwright install --with-deps chromium` nếu thiếu thư viện trình duyệt.

CI có ma trận Windows và Ubuntu với Node 24. Xem kết quả hiện tại trong
[báo cáo Sprint 2](docs/sprint-2-report.md), [báo cáo Sprint 3](docs/sprint-3-report.md),
[báo cáo Sprint 4](docs/sprint-4-report.md) và kết quả bản gốc trong
[báo cáo Sprint 1](docs/sprint-1-report.md).

`npm test` báo lỗi nếu thư mục test integration bị thiếu hoặc không có file test.
`test:search-performance` tạo DB tạm có 10.000 đầu sách, đo 180 phản hồi HTTP sau
18 lượt làm nóng, báo p95 theo từng truy vấn và thất bại nếu p95 từ 2 giây trở lên.
Phép đo gồm truy vấn/SSR và tải hết HTML trên loopback, một request tại một thời
điểm; không đo thời gian render trình duyệt hoặc mạng ngoài.

Kết quả từng đầu việc, nghiệm thu và kịch bản demo nằm trong tài liệu cuối cùng:
[báo cáo Sprint 1](docs/sprint-1-report.md).

## Demo và bàn giao

### Sprint 1

Đây là luồng danh mục Sprint 1 khi demo trên repo hiện tại. Bản gốc trước khi
bổ sung đăng nhập được ghi trong [báo cáo Sprint 1](docs/sprint-1-report.md).

1. Chạy migration và seed, đăng nhập Thủ thư rồi mở danh mục.
2. Thêm `DEMO01`, tên `ĐƯỜNG ĐẾN THƯ VIỆN`, tổng `3`; kiểm tra số còn `3`.
   Khi demo lại trên cùng DB, dùng mã chưa từng có như `DEMO02`; mã đã xóa mềm vẫn được giữ duy nhất.
3. Tìm `đường đến`; xác nhận tìm được sách có chữ hoa tiếng Việt.
4. Sửa tổng thành `5`; kiểm tra tổng/số còn đều `5`.
5. Chọn xóa mềm, thử Hủy rồi mở lại và xác nhận. Sách biến mất khỏi danh mục.
6. Dừng và chạy `npm start` lại. Sách đã xóa vẫn ẩn, các sách khác vẫn còn.
7. Chạy `npm run test:smoke` để có bằng chứng tự động về bản ghi ẩn và số lượng sau restart.

### Sprint 2

Dùng một SQLite riêng cho demo. Đặt `DB_PATH` riêng trong terminal dùng để
chạy ứng dụng và các lệnh cấp tài khoản. Chạy migration, seed và cấp tài
khoản Thủ thư, Quản trị theo mục [Cài và chạy](#cài-và-chạy).

1. Đăng nhập sai một lần để xem thông báo, rồi đăng nhập bằng tài khoản
   Thủ thư. Quản trị cũng vào danh mục quản lý sách.
2. Thêm một đầu sách có tên, tác giả, ISBN và tổng hai bản. Sửa tên sách.
   Mở **Quản lý cuốn**, đổi mã một bản và ghi lại hai mã để dùng ở Sprint 3.
   Danh mục vẫn hiển thị tổng hai bản, còn hai bản.
3. Trong **Độc giả**, tạo thẻ, sửa thông tin liên hệ và tìm lại theo mã.
   Thử tạo một thẻ có cùng mã để xem thông báo từ chối.
4. Cấp tài khoản `READER` cho thẻ vừa tạo. Mở cửa sổ riêng để đăng nhập Bạn
   đọc. Tìm đầu sách vừa tạo theo tên, tác giả và ISBN, kiểm tra cột số còn.
   Mở `/books` bằng tài khoản này để xác nhận máy chủ trả 403.

### Sprint 3

1. Dùng tài khoản Thủ thư. Từ **Mượn trả → Mượn sách → Mượn nhiều bản**, quét
   hoặc nhập mã thẻ và hai mã bản vừa chuẩn bị, mỗi mã bản một dòng. Lập
   phiếu và xác nhận cả hai chi tiết có hạn trả sau 14 ngày lịch.
2. Gia hạn một chi tiết. Kiểm tra hạn mới và nhật ký của bản đó, rồi kiểm
   tra trạng thái của bản còn lại. Lượt đã gia hạn hết quyền gia hạn lần nữa.
3. Tại **Mượn trả**, quét một mã vào ô **Mã vạch để trả sách** và xác nhận.
   Mở lại phiếu để thấy đúng một chi tiết **Đã trả**. Kiểm tra tồn vừa tăng một.
4. Mở **Lịch sử mượn của tôi** bằng tài khoản Bạn đọc tương ứng để đối chiếu
   mã bản, hạn và ngày trả của hai chi tiết.
5. Chạy `npx playwright test -g "overdue screen"` để xem ca quá hạn với ngày
   cố định. Các ca BR-01, BR-02 và BR-04 nằm trong bảng nghiệm thu của
   [báo cáo Sprint 3](docs/sprint-3-report.md#nghiệm-thu-theo-wbs).

### Sprint 4

1. Đăng nhập bằng tài khoản **Thủ thư** (`LIBRARIAN`): kiểm tra thanh điều hướng có **Thống kê** (`/statistics`), không hiển thị **Quy định**, và truy cập trực tiếp `/settings` trả HTTP `403`.
2. Đăng nhập bằng tài khoản **Quản trị viên** (`ADMIN`): mở **Quy định** (`/settings`), cập nhật tiền phạt mỗi ngày hoặc hạn mức mượn/gia hạn, nhấn **Lưu quy định** và tải lại trang để kiểm tra cấu hình đã lưu cùng người cập nhật.
3. Đăng nhập bằng tài khoản **Bạn đọc** (`READER`): tại **Danh mục sách** (`/catalog`), nhấn **Đặt mượn** một đầu sách còn bản khả dụng; kiểm tra màn hình **Đặt mượn của tôi** (`/my-reservations`) hiển thị trạng thái **Chờ xác nhận** kèm mốc hết hạn. Sau đó dùng tài khoản **Thủ thư** mở **Đặt mượn** (`/reservations`) để **Xác nhận mượn** bất kỳ lúc nào trước hạn (hoặc **Từ chối**) và kiểm tra lượt mượn/phiếu mượn vừa tạo.
4. Mở **Quá hạn** (`/loans/overdue`), chọn **Trả sách** cho một lượt quá hạn để xem bảng tạm tính số ngày trễ và tiền phạt theo đơn giá hiện hành, xác nhận trả và đối chiếu thông báo đã chốt tiền phạt cùng hoàn kho.
5. Mở **Thống kê** (`/statistics`) để kiểm tra các thẻ chỉ số tổng hợp, đặt mượn chờ xác nhận, tiền phạt đã ghi nhận/tạm tính, biểu đồ trạng thái lượt mượn, top đầu sách, phân bổ thể loại và danh sách lượt quá hạn cần xử lý.
6. Chạy `npx playwright test tests/e2e/sprint4.spec.js` để tái hiện đầy đủ luồng phân quyền, cấu hình quy định, đặt mượn/xác nhận, ghi nhận phạt quá hạn và giao diện di động cho Sprint 4.

### Nâng cấp và bàn giao

Khi nâng cấp, migration sinh mã cho các bản chưa có barcode và giữ hạn cũ.
Migration 006 gán mỗi lượt mượn cũ vào một phiếu riêng và giữ người lập khi
nhật ký có thông tin đó. Migration 007 khởi tạo bảng cấu hình quy định
`circulation_policies` với bộ giá trị mặc định đang dùng (5 bản, 14 ngày,
1 lần gia hạn 14 ngày, phạt 2.000 VNĐ/ngày, trần 200.000 VNĐ/lượt) và bổ sung
cột lưu vết tiền phạt trên `loans` (`overdue_days`, `fine_amount`, `fine_rate_applied`).
Migration 008 bổ sung `reservation_hold_hours` (mặc định 24 giờ) vào cấu hình và
tạo bảng `reservations` cùng các ràng buộc giữ tối đa một yêu cầu chờ cho mỗi cặp
độc giả – đầu sách và liên kết 1–1 tới `loans` khi được xác nhận.
Các lượt đã trả trước đây được liên kết tới bản tham chiếu; chúng không có
barcode gốc để tái dựng. Nếu dữ liệu cũ vượt giới hạn số bản hoặc tồn kho
không khớp, migration dừng và giữ nguyên dữ liệu. Đối chiếu số liệu và thử
phương án xử lý trên bản sao SQLite trước khi nâng cấp dữ liệu đang dùng.

Lệnh `npm run handoff` lấy file từ workspace đang mở và xuất gói theo danh sách
phân công Sprint 1 trong `scripts/handoff-map.json` vào `artifacts/handoffs/`.
Mỗi báo cáo Sprint tóm tắt mục tiêu, nghiệm thu
và việc còn mở của nhóm. [Sprint 1](docs/sprint-1-report.md) · [Sprint 2](docs/sprint-2-report.md) · [Sprint 3](docs/sprint-3-report.md) · [Sprint 4](docs/sprint-4-report.md)

### Báo cáo cá nhân theo Sprint

Báo cáo cá nhân tổng hợp việc, kết quả và minh chứng từ repo để từng thành
viên đối chiếu. Mỗi Sprint có tám file cá nhân.

| Thành viên       | Sprint 1                                            | Sprint 2                                            | Sprint 3                                            | Sprint 4                                            |
| ---------------- | --------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- |
| Đinh Huy Hoàng   | [Sprint 1](docs/contributions/sprint-1/01-hoang.md) | [Sprint 2](docs/contributions/sprint-2/01-hoang.md) | [Sprint 3](docs/contributions/sprint-3/01-hoang.md) | [Sprint 4](docs/contributions/sprint-4/01-hoang.md) |
| Nguyễn Văn Sơn   | [Sprint 1](docs/contributions/sprint-1/02-son.md)   | [Sprint 2](docs/contributions/sprint-2/02-son.md)   | [Sprint 3](docs/contributions/sprint-3/02-son.md)   | [Sprint 4](docs/contributions/sprint-4/02-son.md)   |
| Hà Quốc Khánh    | [Sprint 1](docs/contributions/sprint-1/03-khanh.md) | [Sprint 2](docs/contributions/sprint-2/03-khanh.md) | [Sprint 3](docs/contributions/sprint-3/03-khanh.md) | [Sprint 4](docs/contributions/sprint-4/03-khanh.md) |
| Nguyễn Ngọc Tiến | [Sprint 1](docs/contributions/sprint-1/04-tien.md)  | [Sprint 2](docs/contributions/sprint-2/04-tien.md)  | [Sprint 3](docs/contributions/sprint-3/04-tien.md)  | [Sprint 4](docs/contributions/sprint-4/04-tien.md)  |
| Bùi Quang Minh   | [Sprint 1](docs/contributions/sprint-1/05-minh.md)  | [Sprint 2](docs/contributions/sprint-2/05-minh.md)  | [Sprint 3](docs/contributions/sprint-3/05-minh.md)  | [Sprint 4](docs/contributions/sprint-4/05-minh.md)  |
| Đàm Quang Huy    | [Sprint 1](docs/contributions/sprint-1/06-huy.md)   | [Sprint 2](docs/contributions/sprint-2/06-huy.md)   | [Sprint 3](docs/contributions/sprint-3/06-huy.md)   | [Sprint 4](docs/contributions/sprint-4/06-huy.md)   |
| Nguyễn Nam Dương | [Sprint 1](docs/contributions/sprint-1/07-duong.md) | [Sprint 2](docs/contributions/sprint-2/07-duong.md) | [Sprint 3](docs/contributions/sprint-3/07-duong.md) | [Sprint 4](docs/contributions/sprint-4/07-duong.md) |
| Nguyễn Trọng Đạt | [Sprint 1](docs/contributions/sprint-1/08-dat.md)   | [Sprint 2](docs/contributions/sprint-2/08-dat.md)   | [Sprint 3](docs/contributions/sprint-3/08-dat.md)   | [Sprint 4](docs/contributions/sprint-4/08-dat.md)   |

## Cấu trúc và hợp đồng

1. [Máy chủ](src/server.js) mở SQLite, áp dụng migration, kiểm tra tồn kho
   và khởi động Express.
2. [Ứng dụng](src/app.js) nạp phiên, kiểm tra CSRF và kiểm soát quyền trước
   khi chuyển yêu cầu đến các route của danh mục, độc giả, mượn trả, đặt mượn (`/reservations`), thống kê (`/statistics`) và cấu hình quy định (`/settings`, riêng `ADMIN`).
3. Route gọi controller để kiểm tra tham số và biểu mẫu. Ví dụ,
   [route mượn trả](src/routes/loans.js) dẫn đến
   [loan controller](src/controllers/loanController.js),
   [route đặt mượn](src/routes/reservations.js) dẫn đến
   [reservation controller](src/controllers/reservationController.js),
   [route cấu hình](src/routes/settings.js) dẫn đến
   [policy controller](src/controllers/policyController.js) và
   [route thống kê](src/routes/statistics.js) dẫn đến
   [statistics controller](src/controllers/statisticsController.js).
4. [Dịch vụ mượn trả](src/services/loanService.js) đọc quy định hiện hành từ
   [policy service](src/services/policyService.js), kiểm tra bản còn, hạn mức,
   quá hạn và chốt tiền phạt khi trả. Dịch vụ gọi [repository](src/repositories/loanRepository.js)
   để ghi phiếu, từng chi tiết, tồn kho và nhật ký trong cùng giao dịch SQLite.
5. Express chuyển hướng hoặc render trang EJS. Thủ thư xem kết quả trên
   màn hình nghiệp vụ. Bạn đọc lấy lịch sử theo hồ sơ liên kết với phiên.

Đặc tả hiện hành theo Excel nằm trong
[SRS Sprint 2–3](specs/001-circulation-and-access/spec.md). Bộ 6 sơ đồ UML và Database ERD nằm trong [thư mục sơ đồ](docs/diagrams/README.md).
[Đặc tả cũ](<initial (1).md>) là tài liệu tham chiếu.

## Xử lý lỗi khi cài/chạy

- Sai Node: chuyển sang Node 24, chạy lại `npm ci`. `better-sqlite3` là native module;
  nếu tải binary không được, kiểm tra kết nối/proxy và hướng dẫn build chính thức
  của [better-sqlite3](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/troubleshooting.md).
- `EADDRINUSE`: dừng tiến trình đang dùng cổng hoặc đổi `PORT` trong `.env`.
- `Stock audit failed`: chạy `npm run db:audit`; giữ DB
  để điều tra, không xóa hay chạy lệnh sửa dữ liệu tùy tiện.
- `SQLITE_BUSY`: kiểm tra có công cụ/tiến trình khác giữ transaction; app chờ tối đa 5 giây.
- Không tìm thấy sách không dấu: tìm đúng dấu tiếng Việt; Sprint 1 chưa yêu cầu bỏ dấu.
