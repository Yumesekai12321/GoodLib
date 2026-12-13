# GoodLib · Sequence Diagrams

## SD-01 · Đăng nhập, bảo vệ CSRF & kiểm soát truy cập (`POST /login`)

```mermaid
sequenceDiagram
  actor User as Người dùng
  participant App as Express App (Origin & Security Headers)
  participant CSRF as CSRF & Session Middleware
  participant AuthCtrl as authController
  participant AuthSvc as authService (bcrypt)
  participant Repo as authRepository
  participant DB as SQLite (users, sessions, login_attempts)

  User->>App: POST /login (username, password, _csrf)
  App->>App: Kiểm tra Same-Origin header (POST)
  App->>CSRF: Nạp session từ cookie & đối chiếu _csrf token
  alt Token CSRF không hợp lệ
    CSRF-->>User: 403 Forbidden (errors/error.ejs)
  else Token hợp lệ
    CSRF->>AuthCtrl: login(req, res)
    AuthCtrl->>AuthSvc: authenticate(username, password, bucket)
    AuthSvc->>Repo: findUserByUsername() & getAttempts()
    Repo->>DB: SELECT users, login_attempts
    AuthSvc->>AuthSvc: bcrypt.compare() & kiểm tra ngưỡng brute-force
    alt Sai mật khẩu hoặc quá giới hạn
      AuthSvc-->>User: 401 hoặc 429 (kèm thông báo lỗi)
    else Đúng thông tin & tài khoản active
      AuthSvc->>DB: Xóa login_attempts & xoay vòng session ID mới
      AuthCtrl-->>User: 302 Redirect (/catalog với READER, /books với LIBRARIAN/ADMIN)
    end
  end
```

## SD-02 · Lập phiếu mượn nhiều bản nguyên tử (`POST /loans/batch`)

```mermaid
sequenceDiagram
  actor Staff as Thủ thư / Quản trị
  participant LoanCtrl as loanController
  participant LoanSvc as loanService
  participant PolicySvc as policyService
  participant ResRepo as reservationRepository
  participant LoanRepo as loanRepository
  participant DB as SQLite (WAL + BEGIN IMMEDIATE)

  Staff->>LoanCtrl: POST /loans/batch (readerCode, copyCodes[], operationId)
  LoanCtrl->>LoanSvc: borrowCopies(input, actorUserId)
  LoanSvc->>DB: BEGIN IMMEDIATE
  LoanSvc->>ResRepo: expireOverdue(now)
  LoanSvc->>PolicySvc: getPolicy()
  LoanSvc->>LoanRepo: findSlipByOperationId(operationId)
  alt Trùng operationId đã thành công
    LoanSvc-->>Staff: Redirect ngay tới phiếu cũ (/loans/slips/:id)
  else Lần lập phiếu mới
    LoanSvc->>LoanRepo: Kiểm tra reader active, quá hạn, hạn mức (openLoans + pendingHolds)
    LoanSvc->>LoanRepo: Kiểm tra từng copy active & khả dụng ngoài các hold
    LoanSvc->>DB: INSERT loan_slips, loans, loan_events(BORROW) & UPDATE books.available_quantity
    LoanSvc->>DB: COMMIT
    LoanSvc-->>Staff: 302 Redirect /loans/slips/:id
  end
```

## SD-03 · Bạn đọc đặt giữ sách & Thủ thư xác nhận cho mượn

```mermaid
sequenceDiagram
  actor Reader as Bạn đọc (READER)
  actor Staff as Thủ thư (LIBRARIAN)
  participant PortalCtrl as readerPortalController
  participant ResCtrl as reservationController
  participant ResSvc as reservationService
  participant DB as SQLite (reservations, loans, books)

  Reader->>PortalCtrl: POST /catalog/:id/reserve
  PortalCtrl->>ResSvc: reserveBook(readerId, bookId)
  ResSvc->>DB: BEGIN IMMEDIATE -> hết hạn hold cũ -> kiểm tra tồn & hạn mức -> INSERT reservations (PENDING)
  ResSvc-->>Reader: Redirect /my-reservations (hiển thị hạn expires_at)

  Staff->>ResCtrl: POST /reservations/:id/confirm (copyCode tùy chọn)
  ResCtrl->>ResSvc: confirmReservation(reservationId, actorUserId, copyCode)
  ResSvc->>DB: BEGIN IMMEDIATE -> kiểm tra chưa hết hạn -> chọn bản rảnh -> tạo loan_slip + loan + event -> UPDATE reservations(CONFIRMED, loan_id)
  ResSvc-->>Staff: Redirect /loans/slips/:slipId
```
