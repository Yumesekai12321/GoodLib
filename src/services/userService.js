import { userRepository } from '../repositories/userRepository.js';
import { provisionUser } from './authService.js';
import { DomainError } from '../utils/errors.js';

export function userService(db, { clock = () => new Date() } = {}) {
  const repository = userRepository(db);

  const toggleActiveTransaction = db.transaction((targetId, shouldActivate, actorUserId) => {
    const target = repository.findById(targetId);
    if (!target) throw new DomainError('Không tìm thấy tài khoản.', 404);
    if (!shouldActivate) {
      if (actorUserId !== null && target.id === actorUserId) {
        throw new DomainError('Không thể tự khóa tài khoản đang đăng nhập.', 422);
      }
      if (
        target.role === 'ADMIN' &&
        target.is_active === 1 &&
        repository.countActiveAdmins() <= 1
      ) {
        throw new DomainError('Không thể khóa quản trị viên hoạt động cuối cùng.', 422);
      }
    }
    repository.setActive(target.id, shouldActivate, clock().toISOString());
    if (!shouldActivate) {
      repository.revokeSessions(target.id);
    }
    return repository.findById(target.id);
  });

  return {
    list() {
      return {
        users: repository.listUsers(),
        availableReaders: repository.listAvailableReaders(),
      };
    },
    listAvailableReaders() {
      return repository.listAvailableReaders();
    },
    async create(input) {
      if (input.role === 'READER') {
        if (input.reader_mode === 'new') {
          const existing = repository.findReaderByCode(input.new_reader_code);
          if (existing) {
            throw new DomainError(
              'Mã độc giả đã tồn tại. Hãy chọn liên kết thẻ có sẵn hoặc nhập mã mới.',
              422,
            );
          }
          return provisionUser(db, {
            username: input.username,
            password: input.password,
            role: 'READER',
            readerCode: input.new_reader_code,
            readerName: input.new_reader_name,
          });
        }
        const existing = repository.findReaderByCode(input.existing_reader_code);
        if (!existing || !existing.is_active) {
          throw new DomainError('Không tìm thấy độc giả đang hoạt động với mã đã chọn.', 422);
        }
        return provisionUser(db, {
          username: input.username,
          password: input.password,
          role: 'READER',
          readerCode: existing.code,
        });
      }

      return provisionUser(db, {
        username: input.username,
        password: input.password,
        role: input.role,
      });
    },
    setActive(targetId, shouldActivate, { actorUserId = null } = {}) {
      return toggleActiveTransaction.immediate(targetId, Boolean(shouldActivate), actorUserId);
    },
  };
}
