# CLI Create Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the existing reader-account CLI prompt for a name and atomically create a missing reader card and its account.

**Architecture:** Keep the existing CLI command and account provisioning service. Extend the service transaction to insert a reader only when its code is unused, and let the CLI collect and validate the name when the code is absent. Existing active-card linking remains unchanged.

**Tech Stack:** Node.js 24 ESM, better-sqlite3, Zod, node:test.

**Spec:** `docs/superpowers/specs/2026-12-01-cli-create-reader-design.md`

## Global Constraints

- Preserve Express/EJS/SQLite, Node 24 ESM, better-sqlite3 and Zod.
- Keep services transactional and SQL in repositories.
- Use isolated databases for tests. Never reset a real database.
- Source code and identifiers use English; UI and handoff documentation use Vietnamese.

## Review Focus

- Existing archived reader code cannot be reused; retain the unique-code invariant and reject it.
- Invalid or empty prompted names must fail validation without writing a reader or user.
- A username conflict after creating a reader must roll back the reader row.
- Existing active reader linking and ADMIN/LIBRARIAN provisioning must keep working.

---

### Task 1: Provision a new reader card transactionally

**Files:**

- Modify: `src/services/authService.js`
- Modify: `src/repositories/authRepository.js`
- Test: `tests/integration/auth.test.js`

**Interfaces:**

- Extend `provisionUser(db, data)` with optional `readerName` for a missing `READER` code.
- Repository adds an insert operation for a reader card using the existing reader schema and normalized search name.

- [x] **Step 1: Add failing integration tests** for creating and linking a new card, linking an existing card, rejecting an archived code, and rolling back the card when user creation fails.
- [x] **Step 2: Run `node --test tests/integration/auth.test.js`** and confirm the new cases fail for the expected service contract.
- [x] **Step 3: Implement the repository insert and provisioning transaction**, validating `readerName` through `readerSchema`, normalizing `name_search`, and relying on rollback for any failure.
- [x] **Step 4: Run `node --test tests/integration/auth.test.js`** and confirm the new cases pass.

### Task 2: Prompt for the missing reader name in CLI

**Files:**

- Modify: `scripts/create-user.js`
- Modify: `README.md`

**Interfaces:**

- Preserve `npm run db:create-user -- <username> READER <reader-code>`.
- Prompt for a required full name only when the reader code is not already active; allow optional contact fields to remain empty.

- [x] **Step 1: Add CLI coverage** using a temporary database and spawned process for new-code prompting and existing-code linking.
- [x] **Step 2: Run the focused CLI tests** and confirm the new-code case fails before implementation.
- [x] **Step 3: Update the CLI prompt flow** to collect a reader name for missing codes and pass it to `provisionUser`; document the behavior in Vietnamese.
- [x] **Step 4: Run focused CLI tests**, then run project lint, format check, integration suite, and browser suite. Browser suite was attempted but the fixture's fixed port 3107 was already occupied by another `tests/fixtures/e2e-server.js` process.

### Task 3: Review implementation artifacts

- [x] **Step 1: Review the diff** against the approved design and ensure no unrelated changes or real database writes occurred.
- [x] **Step 2: Record actual commands and outcomes** in the final handoff.
