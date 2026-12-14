/**
 * In-process Subject / Event Bus implementing the Observer pattern for
 * post-commit domain events.
 */
export function createDomainEventBus({
  clock = () => new Date(),
  onError = (error) => console.error('[DomainEventBus]', error),
} = {}) {
  const listeners = new Map();

  function addListener(eventType, observer) {
    if (typeof eventType !== 'string' || !eventType.trim()) {
      throw new TypeError('Event type must be a non-empty string.');
    }
    if (typeof observer !== 'function') {
      throw new TypeError('Observer must be a function.');
    }
    let group = listeners.get(eventType);
    if (!group) {
      group = new Set();
      listeners.set(eventType, group);
    }
    group.add(observer);
    return () => {
      group.delete(observer);
      if (group.size === 0) listeners.delete(eventType);
    };
  }

  function subscribe(eventType, observer) {
    return addListener(eventType, observer);
  }

  function subscribeAll(observer) {
    return addListener('*', observer);
  }

  function publish(eventType, payload = {}) {
    const event = {
      type: eventType,
      occurredAt: clock().toISOString(),
      payload,
    };
    const exact = listeners.get(eventType);
    const wildcard = listeners.get('*');
    for (const observer of exact ? [...exact] : []) {
      try {
        observer(event);
      } catch (error) {
        onError(error, event);
      }
    }
    for (const observer of wildcard ? [...wildcard] : []) {
      try {
        observer(event);
      } catch (error) {
        onError(error, event);
      }
    }
    return event;
  }

  function listenerCount(eventType) {
    if (eventType) return listeners.get(eventType)?.size ?? 0;
    let total = 0;
    for (const group of listeners.values()) total += group.size;
    return total;
  }

  return { subscribe, subscribeAll, publish, listenerCount };
}
