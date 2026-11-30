# Thiết kế áp dụng Spec Kit cho GoodLib

Ngày: **29/11/2026**. Trạng thái: **Đã duyệt**.

## Mục đích

Áp dụng các phần hữu ích của GitHub Spec Kit để những thay đổi tiếp theo có yêu
cầu rõ ràng, kế hoạch vừa đủ, đầu việc kiểm chứng được và bằng chứng hoàn thành.
Đây là thay đổi công cụ phát triển trong phạm vi dự án hiện tại. Sprint 1 đã
hoàn thành; việc áp dụng công cụ không mở lại các đầu việc đã nghiệm thu hoặc
phê duyệt tính năng của sprint sau.

## Phương án

| Cách áp dụng                                     | Lợi ích                                                  | Đánh đổi                                             |
| ------------------------------------------------ | -------------------------------------------------------- | ---------------------------------------------------- |
| Chỉ tham khảo mẫu và quy trình                   | Ít file, không cần công cụ bổ sung                       | Phải duy trì thủ công các bước và cách gọi lệnh      |
| Tích hợp Codex chính thức, tùy biến theo GoodLib | Có các skill và script chính chủ, dễ sử dụng và nâng cấp | Thêm file công cụ và cần Python khi dùng Specify CLI |

Chọn phương án thứ hai theo đề xuất kỹ thuật. Dùng quy trình cốt lõi và extension
`bug` chính chủ. Giữ các bước clarify, analyze, checklist và converge để kiểm tra
yêu cầu và phần còn thiếu. Chưa cần preset Lean vì dự án coi trọng các kiểm tra
toàn vẹn dữ liệu. Các extension khác có thể được đánh giá khi có nhu cầu cụ thể.

## Phiên bản và tích hợp

- Chốt Spec Kit **v1.4.5**, bản phát hành được `specify self check` báo ngày trên.
  Máy đang có CLI 1.4.2; dùng bản chốt qua môi trường công cụ riêng hoặc `uvx`,
  giữ nguyên bản cài toàn máy. Ghi lại lệnh tái lập và nguồn phát hành.
- Dùng integration `codex`; các skill nằm trong `.agents/skills/speckit-*/`.
  Cú pháp trong Codex là `$speckit-specify`, `$speckit-plan`, v.v.
- Ưu tiên script Python do upstream hỗ trợ để dùng cùng một cách trên Windows
  và Ubuntu. Kiểm tra các script được sinh theo đúng bản phát hành đã chốt.
- Gọi từng skill trong phiên làm việc hiện tại. Không tự khởi chạy workflow tạo
  phiên Codex khác, sự kiện nền hoặc tích hợp Git/GitHub tự động.

## Quy tắc GoodLib

Tạo `.specify/memory/constitution.md` từ `AGENTS.md`, `initial (1).md`, README
và báo cáo Sprint 1. Tài liệu diễn đạt lại quy tắc đã có; không tự đặt thêm chính
sách nghiệp vụ hoặc thay đổi thứ tự ưu tiên chỉ dẫn của người dùng.

- Giữ Node 24 ESM, Express/EJS, SQLite, better-sqlite3 và Zod; giữ kiến trúc
  routes → controllers → services → repositories.
- Không nhận `available_quantity` từ form. Tính số còn trong transaction; Sprint 1
  chưa có bảng loans, nên số lượt chưa trả bằng 0.
- Xóa mềm, giữ mã duy nhất cả với sách đã ẩn. Tìm mã/tên theo NFC và chữ thường
  tiếng Việt, giữ dấu. SQL ở repository; giá trị hiển thị được escape.
- Kiểm thử dùng DB riêng; không reset DB thật. Giữ tác giả commit hiện hữu.
  Push, merge và deploy tiếp tục cần người dùng cho phép.
- Mã nguồn và định danh dùng tiếng Anh; tài liệu sử dụng, bàn giao và nội dung
  hướng tới người dùng dùng tiếng Việt.

## Các file dự kiến

| Vị trí                          | Nội dung                                                                  |
| ------------------------------- | ------------------------------------------------------------------------- |
| `.specify/`                     | Hạ tầng chính chủ, constitution, extension bug và metadata phiên bản      |
| `.agents/skills/speckit-*/`     | Skill Codex do integration chính thức sinh                                |
| `.specify/templates/overrides/` | Mẫu riêng nếu cần gắn WBS, hợp đồng và bằng chứng kiểm thử                |
| `docs/spec-kit.md`              | Hướng dẫn tiếng Việt, cách gọi skill, tái lập, nâng cấp và ví dụ Sprint 1 |
| `AGENTS.md`, `README.md`        | Liên kết tới hướng dẫn và quy tắc mới, giữ nội dung hiện có               |

Giữ báo cáo Sprint 1 làm hồ sơ nghiệm thu hiện có; không sao chép toàn bộ Sprint 1
thành một bộ spec cần triển khai lại. Chỉ tạo `specs/<id>-<change>/` khi có thay
đổi cụ thể được yêu cầu. Lưu các bộ spec hoàn thành làm lịch sử; thay đổi tiếp
theo tham chiếu bộ trước thay vì sửa lại bằng chứng cũ.

## Cách sử dụng

Thay đổi cần kế hoạch: specify → clarify nếu có điểm chưa rõ → plan → tasks →
analyze → implement → converge. Mỗi đầu việc gắn yêu cầu/WBS, file chịu tác động,
tiêu chí nghiệm thu và lệnh kiểm tra phù hợp. Converge phải dẫn chứng phần thiếu;
không biến đề xuất ngoài Sprint 1 thành việc đã được phê duyệt.

Sửa lỗi: bug-assess → bug-fix → bug-test, lưu báo cáo theo từng lỗi trong
`.specify/bugs/<slug>/`. Công việc nhỏ dùng mức tài liệu tương xứng. Không buộc
một chỉnh sửa nhỏ phải đi qua đầy đủ quy trình tính năng.

## Kiểm chứng sau tích hợp

1. Xem toàn bộ diff và trạng thái integration; kiểm tra các skill, đường dẫn
   và metadata phiên bản. Đối chiếu constitution với quy tắc hiện hành.
2. Kiểm tra script lấy đường dẫn và prerequisites bằng dữ liệu thử riêng, không
   tạo tính năng giả hoặc ghi vào DB thật.
3. Chạy lint, format check, integration và Playwright; chạy smoke/nghiệm thu
   khi cần xác nhận luồng thực tế. Báo lệnh, kết quả và phần chưa kiểm chứng.
4. Chỉ xác nhận Windows với kết quả thực chạy tại đây. Khả năng chạy Ubuntu phải
   có bằng chứng riêng; kết quả CI cũ không chứng minh phần tích hợp mới đã chạy.

## Nguồn tham khảo

- [Repo chính thức](https://github.com/github/spec-kit).
- [Áp dụng cho dự án có sẵn](https://github.github.io/spec-kit/how-to/existing-projects.html).
- [Tích hợp Codex](https://github.github.io/spec-kit/integrations/codex.html).
- [Tùy biến theo dự án](https://github.github.io/spec-kit/how-to/customization.html).
