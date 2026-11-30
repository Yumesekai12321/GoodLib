# GoodLib

Read `initial (1).md`, `README.md` and `docs/sprint-1-report.md` before changes.
The current scope covers Sprint 2 and Sprint 3 on top of the verified Sprint 1
baseline, subject to the product decisions in `initial (1).md`. Source code,
identifiers and commits use English; UI and handoff documentation use Vietnamese.

- Preserve Express/EJS/SQLite, Node 24 ESM, better-sqlite3 and Zod.
- Never accept `available_quantity` from form data. Keep it equal to total
  minus open loans atomically and record circulation events in the same transaction.
- Archive instead of deleting. Book codes stay unique including archived rows.
- Normalize Vietnamese search with NFC and lowercase in application code.
- Keep services transactional, SQL in repositories, and templates escaped.
- Use isolated databases for tests. Never reset a real database.
- Run lint, format check, integration and browser tests. Report actual evidence.
- Preserve existing commit authorship. Do not impersonate contributors or create
  commits with other people's identities.
- Do not push, merge or deploy without authorization.

For each task report files, behavior/contract, checks/results and remaining issues.
All Sprint 1 deliverables, cross-platform verification (Windows/Ubuntu) and
technical reviews have been completed and verified against the acceptance criteria.

For changes that need a specification, use the project-local Spec Kit workflow
described in [docs/spec-kit.md](docs/spec-kit.md) and read the
[GoodLib constitution](.specify/memory/constitution.md) before planning.
Apply the workflow only to the scope authorized for the current task.
