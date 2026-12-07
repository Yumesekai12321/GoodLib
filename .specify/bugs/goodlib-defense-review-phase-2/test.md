# Xác minh đợt 2

- Mã: `goodlib-defense-review-phase-2`.
- Đánh giá: [assessment.md](assessment.md).
- Bản sửa: [fix.md](fix.md).
- Kết quả: **verified**.

| Kiểm tra                                        | Kết quả                                                                                                                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chromium với Quản trị và Thủ thư                | Thủ thư thấy 6.000 đ, Quản trị đổi đơn giá. Xác nhận cũ nhận 409, hiện 12.000 đ và giữ lượt mượn đang mở. Xác nhận lại mới ghi trả và ghi 12.000 đ.      |
| Kịch bản tích hợp                               | Qua nửa đêm bị yêu cầu xác nhận lại. Mã cũ vẫn quét trả được và có thể đổi sau khi trả. Dữ liệu nâng cấp đếm đúng lượt trả trễ, tiền phạt cũ giữ nguyên. |
| `npm test`, `npm run test:e2e`                  | 99/99 ca tích hợp, 13/13 ca Chromium đạt.                                                                                                                |
| `npm run test:smoke`, `npm run test:acceptance` | SMOKE PASS, nghiệm thu 12/12, gồm audit trên DB thử.                                                                                                     |
| Lint, định dạng, `git diff --check`             | Đạt. Lần kiểm tra định dạng loại trừ đúng bản đánh giá ban đầu của đợt trước, vốn đã được ghi nhận có cảnh báo Prettier.                                 |

Các ca thử chạy trên SQLite riêng. Kiểm tra chỉ bao phủ đợt 2 và các ca hồi quy hiện có.
