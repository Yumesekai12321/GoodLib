/**
 * Concrete Observer tracking committed circulation and reservation events
 * for activity monitoring and statistics hooks without coupling SQL transactions.
 */
export function createCirculationActivityObserver({ maxEntries = 100 } = {}) {
  const limit = Number.isInteger(maxEntries) && maxEntries > 0 ? maxEntries : 100;
  const entries = [];
  const totals = new Map();

  function handle(event) {
    if (!event || typeof event.type !== 'string') return;
    totals.set(event.type, (totals.get(event.type) ?? 0) + 1);
    entries.unshift(event);
    if (entries.length > limit) entries.length = limit;
  }

  function recent(count = 20) {
    const size = Number.isInteger(count) && count > 0 ? count : 20;
    return entries.slice(0, size);
  }

  function counts() {
    return Object.fromEntries(totals);
  }

  return { handle, recent, counts };
}

export function registerCirculationObservers(
  eventBus,
  activityObserver = createCirculationActivityObserver(),
) {
  const unsubscribe = eventBus.subscribeAll((event) => activityObserver.handle(event));
  return { activityObserver, unsubscribe };
}
