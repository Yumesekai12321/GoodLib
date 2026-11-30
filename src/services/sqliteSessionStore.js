import session from 'express-session';
import { sessionRepository } from '../repositories/authRepository.js';

export class SqliteSessionStore extends session.Store {
  constructor(db) {
    super();
    this.repository = sessionRepository(db);
    this.persist = db.transaction((id, value) => {
      this.repository.removeExpired(Date.now());
      this.repository.upsert(id, JSON.stringify(value), new Date(value.cookie.expires).getTime());
    });
  }

  get(id, callback) {
    let value;
    try {
      const data = this.repository.find(id, Date.now());
      value = data ? JSON.parse(data) : null;
    } catch (error) {
      return callback(error);
    }
    callback(null, value);
  }

  set(id, value, callback) {
    try {
      this.persist.immediate(id, value);
    } catch (error) {
      return callback(error);
    }
    callback();
  }

  destroy(id, callback) {
    try {
      this.repository.remove(id);
    } catch (error) {
      return callback(error);
    }
    callback();
  }
}
