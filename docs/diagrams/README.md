# GoodLib · Bộ sơ đồ UML và thiết kế cơ sở dữ liệu

Thư mục này tổng hợp đầy đủ 6 loại biểu đồ UML và sơ đồ quan hệ thực thể (ERD) bám sát mã nguồn thực tế trên nhánh `main` của GoodLib (Node.js 24, Express 5, EJS, SQLite `better-sqlite3`, 9 migrations `001–009`).

| STT | Tài liệu                                      | Nội dung chính                                                                                                                              |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | [Use Case Diagram](./use-case-diagram.md)     | 4 tác nhân (`Guest`, `READER`, `LIBRARIAN`, `ADMIN`) và toàn bộ ca sử dụng trên danh mục, lưu thông, đặt giữ, thống kê, quy định, tài khoản |
| 2   | [Activity Diagram](./activity-diagram.md)     | `AD-01` Lập phiếu mượn nhiều bản; `AD-02` Đặt giữ sách & xác nhận/hết hạn; `AD-03` Trả sách quá hạn & chốt tiền phạt                        |
| 3   | [Class & Module Diagram](./class-diagram.md)  | Cấu trúc phân tầng Controller, Validator (Zod), Service, `SqliteSessionStore` và Repository trong `src/`                                    |
| 4   | [Sequence Diagram](./sequence-diagram.md)     | `SD-01` Đăng nhập & kiểm tra CSRF/RBAC; `SD-02` Giao dịch mượn sách; `SD-03` Đặt giữ & xác nhận cho mượn                                    |
| 5   | [Component Diagram](./component-diagram.md)   | Thành phần runtime Express/EJS/SQLite, middleware bảo mật (CSP, Same-Origin, Session, CSRF, RBAC) và CLI vận hành                           |
| 6   | [Deployment Diagram](./deployment-diagram.md) | Triển khai cục bộ 1 lệnh (`start:quick`, `.cmd`/`.sh`) và quy trình kiểm định CI/CD 2 nền tảng Ubuntu & Windows                             |
| 7   | [Database ERD](./database-erd.md)             | Sơ đồ thực thể quan hệ 11 bảng nghiệp vụ/runtime (+ `schema_migrations`) qua 9 file migration SQLite                                        |
