CREATE TEMP TABLE book_copy_migration_checks (
  total INTEGER CONSTRAINT book_copy_migration_legacy_quantity_limit CHECK (total <= 100000),
  consistent INTEGER CONSTRAINT book_copy_migration_legacy_stock_mismatch CHECK (consistent = 1)
);
INSERT INTO book_copy_migration_checks
SELECT CASE WHEN is_active=1 THEN total_quantity ELSE 0 END,
  available_quantity = total_quantity - outstanding
  AND (is_active = 1 OR outstanding = 0)
FROM (
  SELECT b.*, (SELECT count(*) FROM loans l WHERE l.book_id = b.id AND l.returned_on IS NULL)
    AS outstanding
  FROM books b
);
DROP TABLE book_copy_migration_checks;

ALTER TABLE books ADD COLUMN isbn TEXT NOT NULL DEFAULT '';
ALTER TABLE books ADD COLUMN author_search TEXT NOT NULL DEFAULT '';
UPDATE books SET author_search = goodlib_normalize_search(author);
CREATE INDEX idx_books_active_author_search ON books(author_search) WHERE is_active=1;
CREATE INDEX idx_books_active_isbn ON books(isbn) WHERE is_active=1;

CREATE TABLE book_copies (
  id INTEGER PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE CHECK (length(code) BETWEEN 1 AND 32 AND code NOT GLOB '*[^A-Z0-9_-]*'),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX idx_book_copies_book ON book_copies(book_id, is_active, id);

ALTER TABLE loans ADD COLUMN book_copy_id INTEGER REFERENCES book_copies(id) ON DELETE RESTRICT;

-- A zero-stock title or oversized archived title with history needs one reference copy.
WITH RECURSIVE copies(book_id, ordinal, quantity) AS (
  SELECT b.id, 1, CASE WHEN b.is_active=0 AND b.total_quantity>100000 THEN 1 ELSE b.total_quantity END
  FROM books b
  WHERE (b.total_quantity>0 AND (b.is_active=1 OR b.total_quantity<=100000))
    OR EXISTS (SELECT 1 FROM loans l WHERE l.book_id=b.id)
  UNION ALL
  SELECT book_id, ordinal + 1, quantity FROM copies WHERE ordinal < quantity
)
INSERT INTO book_copies(book_id, code, is_active, created_at, updated_at)
SELECT c.book_id, printf('COPY-%d-%d', c.book_id, c.ordinal),
  b.is_active AND c.quantity > 0, b.created_at, b.updated_at
FROM copies c JOIN books b ON b.id = c.book_id;

-- Open loans require distinct copies. Returned loans have no old barcode to reconstruct.
WITH numbered_open_loans AS (
  SELECT id, book_id, row_number() OVER (PARTITION BY book_id ORDER BY id) AS ordinal
  FROM loans WHERE returned_on IS NULL
), legacy_links AS (
  SELECT id, book_id, ordinal FROM numbered_open_loans
  UNION ALL
  SELECT id, book_id, 1 FROM loans WHERE returned_on IS NOT NULL
)
UPDATE loans AS l SET book_copy_id = c.id
FROM legacy_links x JOIN book_copies c ON c.code = printf('COPY-%d-%d', x.book_id, x.ordinal)
WHERE l.id = x.id;

CREATE INDEX idx_loans_book_copy ON loans(book_copy_id);
CREATE UNIQUE INDEX idx_open_loan_book_copy ON loans(book_copy_id) WHERE returned_on IS NULL;
