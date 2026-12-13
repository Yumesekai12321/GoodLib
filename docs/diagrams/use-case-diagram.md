# GoodLib · Use Case Diagram

Biểu đồ ca sử dụng tổng hợp theo 4 nhóm tác nhân trong hệ thống (`Guest`, `READER`, `LIBRARIAN`, `ADMIN`). Trong hệ thống thực tế, `ADMIN` kế thừa toàn bộ quyền nghiệp vụ thư viện của `LIBRARIAN` cùng nhóm quyền quản trị (`/settings`, `/users`).

```mermaid
flowchart LR
  Guest(["Khách (Chưa đăng nhập)"])
  Reader(["Bạn đọc (READER)"])
  Librarian(["Thủ thư (LIBRARIAN)"])
  Admin(["Quản trị viên (ADMIN)"])

  subgraph System["Hệ thống quản lý thư viện GoodLib"]
    UC01(["UC-01: Đăng nhập & Đăng xuất"])
    UC02(["UC-02: Tra cứu danh mục (tên, tác giả, ISBN)"])
    UC03(["UC-03: Đặt giữ sách khả dụng & hủy đặt giữ"])
    UC04(["UC-04: Xem lịch sử mượn trả cá nhân"])

    UC05(["UC-05: Quản lý đầu sách & lưu trữ mềm"])
    UC06(["UC-06: Quản lý từng bản sách (book_copies)"])
    UC07(["UC-07: Quản lý thẻ độc giả & tìm kiếm"])
    UC08(["UC-08: Lập phiếu mượn đơn / nhiều bản"])
    UC09(["UC-09: Gia hạn lượt mượn (+14 ngày)"])
    UC10(["UC-10: Trả sách & chốt tiền phạt quá hạn"])
    UC11(["UC-11: Theo dõi quá hạn & nhật ký lưu thông"])
    UC12(["UC-12: Xác nhận / từ chối đặt giữ sách"])
    UC13(["UC-13: Xem thống kê & biểu đồ SVG"])

    UC14(["UC-14: Cấu hình quy định mượn trả (/settings)"])
    UC15(["UC-15: Quản lý tài khoản 3 vai trò (/users)"])
  end

  Guest --> UC01
  Reader --> UC01
  Reader --> UC02
  Reader --> UC03
  Reader --> UC04

  Librarian --> UC01
  Librarian --> UC05
  Librarian --> UC06
  Librarian --> UC07
  Librarian --> UC08
  Librarian --> UC09
  Librarian --> UC10
  Librarian --> UC11
  Librarian --> UC12
  Librarian --> UC13

  Admin -. kế thừa quyền Thủ thư .-> Librarian
  Admin --> UC14
  Admin --> UC15
```
