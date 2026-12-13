# GoodLib · Deployment & CI/CD Diagram

GoodLib đóng gói để chạy trực tiếp trên máy cá nhân với SQLite nhúng (không phụ thuộc dịch vụ CSDL ngoài) và được kiểm định tự động trên hai hệ điều hành qua GitHub Actions.

```mermaid
flowchart LR
  subgraph Local["Môi trường chạy cục bộ (Windows / macOS / Linux)"]
    Entry["Khởi chạy 1 lệnh\nstart-goodlib.cmd | start-goodlib.sh | npm run start:quick"]
    Node["Node.js 24 LTS Runtime\nExpress Server (127.0.0.1:3000)"]
    SQLite[("SQLite Database\ndata/goodlib.db + WAL")]
    BrowserUser["Trình duyệt người dùng\nhttp://127.0.0.1:3000/login"]

    BrowserUser <-->|HTTP Cookie Session + CSRF| Node
    Entry -->|1. Tạo .env & SESSION_SECRET\n2. Migrate 001..009 & Seed\n3. Khởi tạo 3 user demo| SQLite
    Entry -->|4. Khởi động| Node
    Node <-->|better-sqlite3 Native| SQLite
  end

  subgraph CI["GitHub Actions CI (.github/workflows/ci.yml)"]
    Trigger["Push / Pull Request trên main"]
    Ubuntu["Runner: ubuntu-latest (Node 24)\nlint -> format -> 109 IT -> smoke -> acceptance -> Chromium 16 E2E"]
    Windows["Runner: windows-latest (Node 24)\nlint -> format -> 109 IT -> smoke -> acceptance -> Chromium 16 E2E"]
    Artifacts["Upload CI Artifacts\nacceptance-*.json/.md & Playwright report"]

    Trigger --> Ubuntu --> Artifacts
    Trigger --> Windows --> Artifacts
  end
```
