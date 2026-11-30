# Kế hoạch tích hợp Spec Kit

**Mục tiêu** là đưa bộ công cụ Spec Kit cho Codex vào GoodLib và hướng dẫn nhóm
áp dụng cho từng thay đổi trong phạm vi đã duyệt.

**Phạm vi kỹ thuật** gồm Spec Kit v1.4.5, tích hợp `codex`, script Python và
extension `bug`. GoodLib tiếp tục dùng các lệnh kiểm tra hiện có của Node 24.
Xem [thiết kế đã duyệt](../specs/2026-11-29-spec-kit-adoption-design.md).

- [x] Sinh các file chính chủ trong thư mục tạm với `specify init`, tắt native
      events và kiểm kê các file được tạo. Đối chiếu phiên bản, quyền sở hữu file,
      giấy phép và cấu hình extension trước khi chép vào repo.
- [x] Viết constitution cùng hướng dẫn tiếng Việt. Bổ sung mẫu riêng nếu cần
      để truy từ WBS và tiêu chí nghiệm thu tới đầu việc và bằng chứng kiểm thử.
      Dẫn link từ `AGENTS.md` và `README.md`, giữ đặc tả và báo cáo Sprint 1 gốc.
- [x] Kiểm tra việc tìm thư mục feature và đầu vào của scripts trong bản sao
      tạm. Xác minh được có thể lập kế hoạch từ đặc tả riêng và repo không có thay
      đổi tự động đối với Git hoặc ứng dụng.
- [x] Chạy lint, format, integration, Playwright, smoke và acceptance. Đối
      chiếu diff với thiết kế, ghi số ca đạt và giới hạn của môi trường kiểm tra.

## Kết quả

- Specify CLI 1.4.5 báo `ok` cho Codex sau khi thử lưu và checkout bằng Git.
  Có 12 skill. Extension `bug` 1.0.2 được bật, với 0 hook.
- Các script Python đọc thư mục feature, tạo kế hoạch, giữ nội dung kế hoạch
  đã có và dùng mẫu đầu việc GoodLib. Kiểm tra prerequisites trả lỗi khi thiếu
  đầu vào và trả JSON hợp lệ khi đủ file.
- Trên Windows với Node 24.22.3, chạy thành công `npm ci`, `npm run lint`,
  `npm run format:check`, `npm test` (21/21), `npm run test:e2e` (3/3),
  `npm run test:smoke` và `npm run test:acceptance` (12/12).
- Đợt này kiểm chứng tích hợp trên Windows. Kết quả Ubuntu trong báo cáo
  Sprint 1 áp dụng cho bản bàn giao Sprint 1.
