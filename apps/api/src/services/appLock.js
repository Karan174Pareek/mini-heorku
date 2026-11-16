const { AsyncLocalStorage } = require('async_hooks');

/**
 * In-memory per-app mutation lock.
 * Serializes all deployments, config changes, and rollbacks for a given appSlug.
 * Re-entrant for the same asynchronous execution chain via AsyncLocalStorage.
 * Note: Single-instance limitation documented in ADR 4.
 */
class AppLock {
  constructor() {
    this.locks = new Map();
    this.storage = new AsyncLocalStorage();
  }

  /**
   * Executes fn() exclusively for the specified appSlug.
   * Concurrent callers for the same appSlug will queue and execute sequentially.
   * Nested calls within the same execution flow are permitted to re-enter.
   *
   * @param {string} appSlug
   * @param {Function} fn
   * @returns {Promise<any>}
   */
  async withLock(appSlug, fn) {
    if (!appSlug) return await fn();

    // Check if the current async call stack already holds the lock
    const currentHeld = this.storage.getStore();
    if (currentHeld && currentHeld.has(appSlug)) {
      return await fn();
    }

    // Wait for any existing lock on this slug held by another chain
    while (this.locks.has(appSlug)) {
      try {
        await this.locks.get(appSlug);
      } catch (_) {
        // previous operation error doesn't block the next queued operation
      }
    }

    let releaseLock;
    const lockPromise = new Promise((resolve) => {
      releaseLock = resolve;
    });

    this.locks.set(appSlug, lockPromise);

    const nextHeld = new Set(currentHeld || []);
    nextHeld.add(appSlug);

    try {
      return await this.storage.run(nextHeld, async () => {
        return await fn();
      });
    } finally {
      if (this.locks.get(appSlug) === lockPromise) {
        this.locks.delete(appSlug);
      }
      releaseLock();
    }
  }
}

const appLock = new AppLock();
module.exports = appLock;
