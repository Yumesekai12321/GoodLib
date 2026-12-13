# GoodLib · Class & Module Diagram

GoodLib tổ chức mã nguồn theo kiến trúc ES Modules (factory functions, dependency injection `db` và `clock`) cùng các lớp chuyên trách (`SqliteSessionStore`, `AppError`). Sơ đồ dưới đây ánh xạ chính xác các module thực tế trong `src/`.

```mermaid
classDiagram
  direction TB

  class AppFactory {
    +createApp(db, options) ExpressApp
  }

  class AuthMiddleware {
    +sessionMiddleware
    +csrfMiddleware
    +requireRoles(...roles) Handler
    +errorHandler(err, req, res, next)
  }

  class SqliteSessionStore {
    -db: Database
    +get(sid, cb)
    +set(sid, session, cb)
    +destroy(sid, cb)
    +touch(sid, session, cb)
  }

  class Controllers {
    +authController(authService, cookieName, opts)
    +bookController(bookService)
    +bookCopyController(bookCopyService)
    +readerController(readerService)
    +loanController(loanService)
    +reservationController(reservationService)
    +policyController(policyService)
    +statisticsController(statisticsService)
    +userController(userService)
    +readerPortalController(books, loans, reservations)
  }

  class ValidatorsZod {
    +bookSchemas
    +readerSchemas
    +loanSchemas
    +reservationSchemas
    +policySchemas
    +userSchemas
  }

  class ServicesLayer {
    +bookService(db, clock)
    +bookCopyService(db, clock)
    +readerService(db, clock)
    +loanService(db, clock)
    +reservationService(db, clock)
    +policyService(db, clock)
    +statisticsService(db, clock)
    +authService(db)
    +userService(db, clock)
    +auditStock(db, clock)
  }

  class FineAndUtils {
    +calculateOverdueFine(overdueDays, policy)
    +normalizeSearch(text)
    +todayLocalDate(now)
    +AppError
  }

  class DomainEventBus {
    +subscribe(eventType, observer)
    +subscribeAll(observer)
    +publish(eventType, payload)
    +listenerCount(eventType)
  }

  class CirculationActivityObserver {
    +handle(event)
    +recent(count)
    +counts()
  }

  class RepositoriesLayer {
    +bookRepository(db)
    +bookCopyRepository(db)
    +bookSearchRepository(db)
    +readerRepository(db)
    +loanRepository(db)
    +reservationRepository(db)
    +policyRepository(db)
    +statisticsRepository(db)
    +inventoryRepository(db)
    +authRepository(db)
    +userRepository(db)
  }

  AppFactory --> AuthMiddleware : mounts security
  AppFactory --> Controllers : mounts routes
  AppFactory --> DomainEventBus : registers observers
  DomainEventBus --> CirculationActivityObserver : notifies post-commit
  AuthMiddleware --> SqliteSessionStore : persists sessions
  Controllers --> ValidatorsZod : validates req.body/query
  Controllers --> ServicesLayer : executes use cases
  ServicesLayer --> RepositoriesLayer : runs SQL in transaction
  ServicesLayer --> DomainEventBus : publishes committed events
  ServicesLayer --> FineAndUtils : normalizes & calculates fines
```
