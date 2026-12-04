/**
 * Lightweight publish-subscribe event bus for decoupled communication between
 * core modules, ECS systems, and UI layers.
 */
export class EventBus {
    /**
     * Creates an empty event bus backed by a map of event names to listener sets.
     */
    constructor() {
        this.listeners = new Map();
    }

    /**
     * Subscribes a callback to an event.
     *
     * @param {string} eventName - Event identifier to listen for.
     * @param {Function} callback - Handler invoked with the emitted payload.
     * @returns {Function} Unsubscribe function that removes this listener.
     */
    on(eventName, callback) {
        if (typeof callback !== "function") {
            throw new Error("Event callback must be a function.");
        }

        if (!this.listeners.has(eventName)) {
            this.listeners.set(eventName, new Set());
        }

        const callbacks = this.listeners.get(eventName);
        callbacks.add(callback);

        return () => this.off(eventName, callback);
    }

    /**
     * Subscribes a callback that automatically unsubscribes after its first invocation.
     *
     * @param {string} eventName - Event identifier to listen for once.
     * @param {Function} callback - Handler invoked at most once with the payload.
     * @returns {Function} Unsubscribe function to cancel before the event fires.
     */
    once(eventName, callback) {
        let unsubscribe;

        const wrapper = (payload) => {
            // Unsubscribe before invoking callback to prevent re-entrancy loops.
            unsubscribe();
            callback(payload);
        };

        unsubscribe = this.on(eventName, wrapper);

        return unsubscribe;
    }

    /**
     * Removes a specific listener from an event.
     *
     * @param {string} eventName - Event identifier.
     * @param {Function} callback - Previously registered callback reference.
     * @returns {boolean} True if the listener was found and removed.
     */
    off(eventName, callback) {
        const callbacks = this.listeners.get(eventName);

        if (!callbacks) {
            return false;
        }

        const removed = callbacks.delete(callback);

        // Prune empty sets so the listener map does not retain unused keys.
        if (callbacks.size === 0) {
            this.listeners.delete(eventName);
        }

        return removed;
    }

    /**
     * Emits an event to all currently registered listeners.
     *
     * @param {string} eventName - Event identifier to emit.
     * @param {*} [payload={}] - Data passed to each listener.
     */
    emit(eventName, payload = {}) {
        const callbacks = this.listeners.get(eventName);

        if (!callbacks) {
            return;
        }

        // Iterate over a shallow copy so listeners (e.g. `once`) can safely mutate the Set.
        for (const callback of [...callbacks]) {
            callback(payload);
        }
    }

    /**
     * Removes all registered listeners for every event.
     */
    clear() {
        this.listeners.clear();
    }
}
