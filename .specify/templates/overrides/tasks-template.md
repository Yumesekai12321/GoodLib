---
description: 'Mẫu đầu việc GoodLib theo câu chuyện người dùng và WBS'
---

# Đầu việc cho [tên thay đổi]

Đọc `spec.md`, `plan.md` và constitution. Ghi mục WBS khi đã có phân công.
Các mục phải tham chiếu đúng yêu cầu hoặc tiêu chí nghiệm thu trong đặc tả và
nêu đường dẫn file cụ thể. Tài liệu chỉ liệt kê đầu việc thuộc phạm vi đã duyệt.

## Giai đoạn 1 · Chuẩn bị

Liệt kê bước chuẩn bị cần thiết cho thay đổi. Bỏ qua các mục khởi tạo mà
GoodLib đã có.

## Giai đoạn 2 · Điều kiện chung

Liệt kê đầu việc cần xong trước các câu chuyện người dùng, ví dụ quy tắc dữ
liệu hoặc fixture chung. Với thay đổi SQLite, chỉ rõ migration và cách kiểm
tra bản cài mới cũng như dữ liệu đang có.

## Giai đoạn 3 trở đi · Từng câu chuyện người dùng

Tách một giai đoạn cho mỗi câu chuyện, theo thứ tự ưu tiên. Ghi mục tiêu và
cách kiểm tra độc lập. Mỗi đầu việc dùng một dòng theo cấu trúc dưới đây.
Chỉ đánh dấu `[P]` nếu thực sự có thể chạy song song.

```text
- [ ] T001 [US1] [WBS nếu có] Thay đổi <file>; đáp ứng <mã tiêu chí>.
- [ ] T002 [P] [US2] [WBS nếu có] Kiểm tra <hành vi> tại <file>; đáp ứng <mã tiêu chí>.
```

Ghi kiểm thử có ý nghĩa khi thay đổi hợp đồng hoặc cần chặn tái diễn lỗi.
Kiểm thử dữ liệu dùng DB riêng. Nêu rõ thứ tự, phần phụ thuộc và bước rà soát chung.

## Giai đoạn cuối · Xác minh và bàn giao

Ghi các lệnh phù hợp, bao gồm lint, kiểm tra định dạng, tích hợp và Playwright.
Thêm smoke hoặc nghiệm thu khi cần. Khi có kết quả, lưu bằng chứng thực tế theo
mẫu dưới đây, rồi mới đánh dấu đầu việc tương ứng.

| Yêu cầu hoặc ca nghiệm thu | WBS / đầu việc | File hoặc lệnh kiểm tra | Kết quả thực tế |
| -------------------------- | -------------- | ----------------------- | --------------- |
| [mã]                       | [mã liên quan] | [đường dẫn hoặc lệnh]   | [chưa chạy]     |
