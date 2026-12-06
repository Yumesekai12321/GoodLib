import { readerRepository } from '../repositories/readerRepository.js';
import { countActiveReaderReservations } from '../repositories/reservationRepository.js';
import { DomainError } from '../utils/errors.js';
import { normalizeSearch } from '../utils/normalize.js';

const pageSize = 10;

function normalizeReader(values) {
  return { ...values, name_search: normalizeSearch(values.full_name) };
}

export function readerService(db, { clock = () => new Date() } = {}) {
  const repository = readerRepository(db);

  function get(id) {
    const reader = repository.findActive(id);
    if (!reader) throw new DomainError('Không tìm thấy độc giả đang hoạt động.', 404);
    return reader;
  }

  function requireUniqueCode(code, id) {
    const existing = repository.findCode(code);
    if (existing && existing.id !== id) {
      throw new DomainError('Mã độc giả đã tồn tại, kể cả độc giả đã xóa mềm.', 409, 'code');
    }
  }

  const list = db.transaction((keyword, requestedPage) => {
    const query = normalizeSearch(keyword);
    const total = repository.count(query);
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, pages);
    const readers = repository.search(query, pageSize, (page - 1) * pageSize);
    return { readers, pagination: { page, pages, total } };
  });

  const create = db.transaction((values) => {
    requireUniqueCode(values.code);
    const now = new Date().toISOString();
    return repository.insert({
      ...normalizeReader(values),
      created_at: now,
      updated_at: now,
    });
  });

  const update = db.transaction((id, values) => {
    get(id);
    requireUniqueCode(values.code, id);
    repository.update({ ...normalizeReader(values), id, updated_at: new Date().toISOString() });
  });

  const archive = db.transaction((id) => {
    get(id);
    if (repository.hasOpenLoans(id)) {
      throw new DomainError('Không thể xóa mềm độc giả còn sách chưa trả.');
    }
    const now = clock().toISOString();
    if (countActiveReaderReservations(db, id, now) > 0) {
      throw new DomainError(
        'Không thể xóa mềm độc giả còn lượt đặt giữ. Hãy xử lý các lượt đặt mượn trước.',
      );
    }
    repository.archive(id, now);
  });

  return {
    get,
    list,
    create: create.immediate,
    update: update.immediate,
    archive: archive.immediate,
  };
}
