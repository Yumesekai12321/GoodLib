# S2-09 · Phiếu kiểm tra demo của phần việc Nguyễn Nam Dương

Ngày thực hiện **30/11/2026**, trên Windows, Node **24.22.2**, npm **11.19.1**.
Codex thực hiện lượt kiểm tra tự động này theo yêu cầu của người dùng để bổ sung
hồ sơ phần việc S2-09. Người trực tiếp thao tác thủ công của nhóm chưa được xác nhận.
Nguồn nền là commit `b92b866f16d3ec0824f346f998366ad429e362a9`, cộng ca demo
và tài khoản fixture riêng trong cùng thay đổi với phiếu này.

Phạm vi lấy theo file `07-nguyen-nam-duong.md` được người dùng cung cấp.
S2-09 gồm kiểm tra kịch bản độc giả và mượn/trả. README hiện chia các bước này
ở cả [demo Sprint 2 và Sprint 3](../../../README.md#demo-và-bàn-giao).
Mã `2.8` trong báo cáo hiện hành được giữ để đối chiếu, còn mã phân công tham khảo
của Dương là `S2-09`. File Excel gốc chưa được kiểm tra lại trong lượt này.

## Kết quả từng luồng

Các bước sau được thực thi bằng bộ kiểm thử, dùng SQLite tạm. Ngày nghiệp vụ của
fixture trình duyệt được cố định tại 29/11/2026 để hạn trả có thể tái hiện.

| Ca      | Đầu vào và thao tác                                                     | Mong đợi và thực tế quan sát                                                               | Kết quả | Minh chứng                                                        |
| ------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------- | ----------------------------------------------------------------- |
| DEMO-01 | Tài khoản demo nhập sai mật khẩu, sau đó nhập đúng                      | Sai bị từ chối trên trang đăng nhập; đúng chuyển đến `/books`                              | Đạt     | [Ca demo](../../../tests/e2e/sprint-2-demo.spec.js)               |
| DEMO-02 | Tạo `S2DEMO09`, sửa email thành `s2-demo@example.com`                   | Danh sách hiển thị thông tin đã sửa                                                        | Đạt     | [Ảnh tìm thẻ](evidence/07-duong-2026-11-30/reader-search.png)     |
| DEMO-03 | Tạo lại mã `s2demo09`, rồi tìm thẻ theo mã                              | POST trả 409, có báo lỗi; tìm thấy đúng một thẻ với tên và email ban đầu                   | Đạt     | [Ảnh mã trùng](evidence/07-duong-2026-11-30/duplicate-reader.png) |
| DEMO-04 | Thêm đầu sách, tìm bằng tác giả và ISBN; thêm, đổi mã, xóa mềm bản sách | Tìm thấy sách; số bản còn và tổng lần lượt 1/1 rồi 0/0                                     | Đạt     | [Ca bản sách](../../../tests/e2e/book-copies.spec.js)             |
| DEMO-05 | Tạo `E2EBORROW`, mượn `VN001`, thử hủy trả rồi xác nhận trả             | Hạn 13/12/2026; tồn 5→4; hủy giữ lượt mở; trả thành công, tồn về 5 và lịch sử còn          | Đạt     | [Ca mượn/trả](../../../tests/e2e/circulation.spec.js)             |
| DEMO-06 | Nhập mã thẻ và `SCANVN003` bằng bàn phím, gia hạn rồi trả               | Gia hạn đến 27/12/2026; mất quyền gia hạn lần nữa; nhật ký có người thao tác và hạn cũ/mới | Đạt     | [Ca quét và gia hạn](../../../tests/e2e/circulation.spec.js)      |
| DEMO-07 | Mượn `BATCHVN004A` và `BATCHVN004B` trong một phiếu; trả A              | Hai chi tiết cùng hạn 13/12/2026; A đã trả, B vẫn đang mượn                                | Đạt     | [Ca phiếu nhiều bản](../../../tests/e2e/circulation.spec.js)      |
| DEMO-08 | Bạn đọc tìm sách, mở lịch sử riêng và thử trang nhân viên               | Tìm đúng sách; chỉ thấy lượt của hồ sơ mình; `/loans` trả 403                              | Đạt     | [Ca Bạn đọc](../../../tests/e2e/reader-portal.spec.js)            |
| DEMO-09 | Thử thông tin độc giả sai, mã trùng và vai trò truy cập                 | Các ca integration về độc giả và xác thực đạt                                              | Đạt     | [Log tích hợp](evidence/07-duong-2026-11-30/integration.log)      |

## Lệnh và kết quả

| Lệnh                           | Kết quả                                                          | Log                                                         |
| ------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| `npm run lint`                 | Exit 0                                                           | [Lint](evidence/07-duong-2026-11-30/lint.log)               |
| `npm run format:check`         | Exit 0                                                           | [Định dạng](evidence/07-duong-2026-11-30/format.log)        |
| `npm test`                     | 71 đạt, 0 lỗi, 0 bỏ qua; exit 0                                  | [Integration](evidence/07-duong-2026-11-30/integration.log) |
| `npm run test:e2e -- --headed` | 10 ca Chromium đạt, gồm 9 ca cũ và 1 ca demo mới; exit 0         | [Trình duyệt](evidence/07-duong-2026-11-30/browser.log)     |
| `npm run test:smoke`           | Đạt khởi tạo, CRUD, restart và dữ liệu lưu bền; exit 0           | [Smoke](evidence/07-duong-2026-11-30/smoke.log)             |
| `npm run test:acceptance`      | 12/12 bước đạt, gồm migration/seed lặp, restart và audit; exit 0 | [Nghiệm thu](evidence/07-duong-2026-11-30/acceptance.log)   |

Tài khoản và thông tin độc giả trong ca demo là dữ liệu fixture. Các bài kiểm tra
tự tạo cơ sở dữ liệu riêng. Log được lưu trực tiếp trong `docs` để đi cùng commit.

## Sự cố trong lượt xác minh

| Sự cố                                                                                      | Xử lý và kết quả kiểm tra lại                                                                 |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Sandbox chặn HTTP localhost bằng `EACCES` ở integration, smoke và acceptance               | Chạy lại với quyền cho phép localhost; cả ba lệnh đạt.                                        |
| Cài Chromium headless shell gặp `ENOSPC`; acceptance đồng thời gặp `SQLITE_IOERR_TRUNCATE` | Dừng lượt tải, sử dụng Chromium đầy đủ đã cài bằng `--headed`; chạy lại acceptance đạt 12/12. |
| Ca demo mới dùng chung `goodlib-test` với các ca trước nên gặp giới hạn số lượt đăng nhập  | Bổ sung tài khoản fixture `goodlib-s2-demo`; chạy lại toàn bộ suite trình duyệt đạt 10/10.    |

Trong phạm vi các ca đã chạy, chưa phát hiện lỗi sản phẩm cần chuyển cho người
phụ trách sửa. Các sự cố trên đã được xử lý ở môi trường và dữ liệu kiểm thử.

## Bàn giao và mục còn cần xác nhận

Kết quả kỹ thuật của S2-09 đã có lượt chạy và minh chứng bổ sung ngày 30/11/2026.
Nhóm có thể dùng phiếu này làm đầu vào nghiệm thu phần việc của Dương.

- Thử máy quét vật lý vẫn chờ thiết bị và người thực hiện. Ca bàn phím mô phỏng đã đạt.
- Ngày demo thực tế và người trình bày cần được nhóm ghi nhận nếu có buổi trình bày.
- Sprint Review, Retrospective và quyết định tích hợp `develop` còn chờ nhóm theo báo cáo Sprint 2.
- Lượt này xác minh trên Windows. Kết quả Ubuntu trước đây nằm trong báo cáo nhóm.

## Tái hiện

Cài phụ thuộc bằng `npm ci`, cài Chromium theo README, sau đó chạy các lệnh ở bảng
trên tại thư mục gốc repo. Playwright tự khởi tạo máy chủ và DB fixture, dùng cổng 3107. Ca demo riêng có thể chạy bằng
`npm run test:e2e -- tests/e2e/sprint-2-demo.spec.js --headed`.
