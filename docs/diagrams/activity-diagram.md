# GoodLib · Activity Diagrams

Các sơ đồ hoạt động mô tả 3 quy trình nghiệp vụ cốt lõi chạy trong giao dịch SQLite nguyên tử.

## AD-01 · Lập phiếu mượn đơn / nhiều bản (`POST /loans`, `POST /loans/batch`)

```mermaid
flowchart TD
  Start([Bắt đầu: Thủ thư gửi biểu mẫu mượn]) --> AuthCSRF[Kiểm tra phiên, quyền LIBRARIAN/ADMIN và CSRF token]
  AuthCSRF --> ZodCheck{Dữ liệu hợp lệ theo Zod?}
  ZodCheck -- Không --> Err422[Trả 422 kèm lỗi từng trường & giữ nguyên giá trị nhập] --> EndStop([Kết thúc])
  ZodCheck -- Có --> Idemp{Kiểm tra operation_id đã tồn tại?}
  Idemp -- Có --> OpenExisting[Chuyển hướng tới phiếu mượn đã lập] --> EndOk([Hoàn tất])
  Idemp -- Không --> BeginTx[Bắt đầu BEGIN IMMEDIATE transaction & hết hạn reservation quá hạn]
  BeginTx --> CheckReader{Thẻ độc giả active & không có lượt quá hạn?}
  CheckReader -- Không --> RollbackErr[Rollback & báo lỗi từ chối 409] --> EndStop
  CheckReader -- Có --> CheckQuota{Tổng lượt mở + đặt giữ + số bản mới <= max_open_loans?}
  CheckQuota -- Vượt hạn mức --> RollbackErr
  CheckQuota -- Đủ hạn mức --> CheckCopies{Từng bản sách active, chưa cho mượn & không vướng hold khác?}
  CheckCopies -- Không hợp lệ --> RollbackErr
  CheckCopies -- Hợp lệ --> WriteAll[Ghi loan_slips, loans, loan_events BORROW và trừ available_quantity nguyên tử]
  WriteAll --> CommitTx[Commit transaction & chuyển hướng chi tiết phiếu mượn] --> EndOk
```

## AD-02 · Đặt giữ sách khả dụng & Xác nhận mượn

```mermaid
flowchart TD
  RStart([Bạn đọc bấm Đặt mượn tại /catalog]) --> ExpireFirst[Cập nhật các đặt giữ quá hạn sang EXPIRED]
  ExpireFirst --> REligible{Độc giả active, chưa quá hạn, chưa giữ đầu sách này & còn hạn mức?}
  REligible -- Không --> RReject[Từ chối & giữ nguyên tồn kho]
  REligible -- Có --> RBookAvail{Đầu sách active và còn bản khả dụng ngoài các hold?}
  RBookAvail -- Hết bản khả dụng --> RReject
  RBookAvail -- Còn bản --> RCreate[Ghi reservations trạng thái PENDING với expires_at = now + hold_hours]
  RCreate --> WaitStaff{Thủ thư xử lý trước expires_at}
  WaitStaff -- Quá hạn --> AutoExp[Chuyển EXPIRED & giải phóng slot]
  WaitStaff -- Bạn đọc hủy --> Cancel[Chuyển CANCELLED & giải phóng slot]
  WaitStaff -- Thủ thư từ chối --> Reject[Chuyển REJECTED & giải phóng slot]
  WaitStaff -- Thủ thư xác nhận mượn --> PickCopy[Kiểm tra điều kiện mượn & gán mã bản sách rảnh]
  PickCopy --> ConvertLoan[Tạo phiếu mượn + loan + BORROW event + gán status=CONFIRMED & loan_id trong 1 transaction]
```

## AD-03 · Trả sách quá hạn & Chốt tiền phạt (`GET/POST /loans/:id/return`)

```mermaid
flowchart TD
  Start([Thủ thư mở xác nhận trả bản sách]) --> CalcPreview[Đọc policy hiện tại & tính preview overdue_days, fine_amount]
  CalcPreview --> ConfirmSubmit[Thủ thư bấm Xác nhận trả sách kèm preview values]
  ConfirmSubmit --> BeginTx[BEGIN IMMEDIATE & khóa lượt mượn chưa trả]
  BeginTx --> AlreadyReturned{returned_on IS NOT NULL?}
  AlreadyReturned -- Có --> RejectDouble[Rollback 409 — chặn trả trùng & hoàn kho 2 lần]
  AlreadyReturned -- Không --> Recompute[Tính lại overdue_days & fine_amount theo thời điểm trả hiện tại]
  Recompute --> DriftCheck{Số ngày trễ hoặc tiền phạt lệch bản xem trước?}
  DriftCheck -- Lệch --> RefreshConfirm[Rollback & hiển thị lại màn hình xác nhận mới]
  DriftCheck -- Khớp --> PersistReturn[Cập nhật returned_on, overdue_days, fine_amount, fine_rate_applied; ghi RETURN event & +1 available_quantity]
  PersistReturn --> Commit([Commit thành công & hiển thị kết quả])
```
