# Dùng Spec Kit với GoodLib

GoodLib dùng [GitHub Spec Kit v1.4.5](https://github.com/github/spec-kit/releases/tag/v1.4.5)
cho các thay đổi cần đặc tả và các lỗi cần điều tra. Đọc
[nguyên tắc dự án](../.specify/memory/constitution.md) trước khi lập kế hoạch.
[Báo cáo Sprint 1](sprint-1-report.md) tiếp tục là hồ sơ nghiệm thu của bản bàn giao.

## Bắt đầu trong Codex

Mở GoodLib ở thư mục gốc trong Codex. Gọi từng skill trong khung chat.
Các skill đã nằm trong `.agents/skills/speckit-*/`. Script dùng Python 3.11+
và gọi `python3` theo mẫu upstream. Trên Windows, nếu trình thông dịch có
tên `python` hoặc `py -3`, dùng tên đó khi chạy script. Các lệnh chạy và kiểm
thử ứng dụng vẫn theo [README](../README.md).

1. `$speckit-specify <yêu cầu đã duyệt>` tạo `spec.md` cho một thay đổi cụ thể.
   Ghi WBS nếu có, hành vi người dùng và tiêu chí nghiệm thu đo được.
2. `$speckit-clarify` làm rõ quy tắc nghiệp vụ còn thiếu. Có thể bỏ qua nếu
   yêu cầu đã rõ.
3. `$speckit-plan` xác định các lớp, hợp đồng và cách kiểm tra cần thiết.
   Dùng `$speckit-checklist` khi cần rà chất lượng yêu cầu.
4. `$speckit-tasks` chia đầu việc theo câu chuyện người dùng. Mẫu của GoodLib
   nối yêu cầu, WBS, file và kết quả thực chạy. `$speckit-analyze` rà mâu thuẫn
   giữa đặc tả, kế hoạch và danh sách đầu việc.
5. `$speckit-implement` thực hiện phần việc được giao. `$speckit-converge` đối
   chiếu kết quả với tiêu chí và chỉ bổ sung việc thiếu trong phạm vi đã duyệt.
   Báo lệnh kiểm tra và kết quả thực tế trước khi bàn giao.

Đầu ra của quy trình nằm trong `specs/<id>-<change>/`. File `.specify/feature.json`
chỉ lưu thay đổi đang chọn trên máy. Có thể chỉ rõ `SPECIFY_FEATURE_DIRECTORY`
khi chạy script để kiểm tra một thư mục cụ thể. Repo lưu các bộ đặc tả hoàn tất
làm lịch sử. Khi có yêu cầu mới, tạo bộ riêng và dẫn tới yêu cầu trước nếu liên quan.

Với chỉnh sửa nhỏ, có thể ghi yêu cầu và kết quả ngay trong phần bàn giao.
Với một lỗi cần theo dõi, dùng `$speckit-bug-assess`, `$speckit-bug-fix` và
`$speckit-bug-test` với cùng một `slug=<tên-lỗi>`. Các báo cáo nằm trong
`.specify/bugs/<slug>/`. Chỉ ghi đã xác minh khi ca kiểm tra xác nhận được
triệu chứng ban đầu đã hết.

## Ví dụ đối chiếu từ Sprint 1

Đầu việc **S1-06** yêu cầu tìm chứa theo mã hoặc tên và so khớp hoa thường tiếng
Việt. Tiêu chí **BK-05** kiểm tra rằng truy vấn `đất rừng` khớp tên sách
`ĐẤT RỪNG PHƯƠNG NAM`, kể cả khi từ khóa ở dạng NFD. Hai điểm triển khai là
`src/utils/normalize.js` và `src/repositories/bookSearchRepository.js`.
Bằng chứng nằm ở `tests/integration/search.test.js` và bước **AC-06** của
`npm run test:acceptance`. Đây là ví dụ đọc lại việc đã hoàn tất.

## Tái lập và nâng cấp

Các file chính chủ đã có trong repo. Để sinh lại cùng phiên bản, chạy các lệnh
sau **trong một thư mục trống bên ngoài GoodLib**, với `uvx` và Codex sẵn có.

```powershell
$specKitSource = 'git+https://github.com/github/spec-kit.git@v1.4.5'
uvx --from $specKitSource specify version
uvx --from $specKitSource specify init --here --integration codex --script py --extension bug --integration-options="--events false" --non-interactive
```

Để kiểm tra bộ tích hợp hiện tại, chạy từ thư mục GoodLib.

```powershell
$specKitSource = 'git+https://github.com/github/spec-kit.git@v1.4.5'
uvx --from $specKitSource specify integration status --json
uvx --from $specKitSource specify extension list
```

Khi có nhu cầu nâng cấp, thử bản chốt mới trong thư mục trống rồi xem thay đổi
trước khi cập nhật repo. Giữ constitution và `.specify/templates/overrides/`
khi đối chiếu. Repo dùng các skill gọi trong chat, với native events tắt và
chỉ có extension `bug` phiên bản 1.0.2. Các file sinh từ upstream tuân theo
[giấy phép MIT](../.specify/LICENSE).

Xem thêm [tích hợp Codex](https://github.github.io/spec-kit/integrations/codex.html)
và [cách dùng với dự án có sẵn](https://github.github.io/spec-kit/how-to/existing-projects.html).
