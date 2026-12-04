export class EventBus {
    constructor() {
        this.listeners = new Map();
    }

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

    once(eventName, callback) {
        let unsubscribe;

        const wrapper = (payload) => {
            unsubscribe();
            callback(payload);
        };

        unsubscribe = this.on(eventName, wrapper);

        return unsubscribe;
    }

    off(eventName, callback) {
        const callbacks = this.listeners.get(eventName);

        if (!callbacks) {
            return false;
        }

        const removed = callbacks.delete(callback);

        if (callbacks.size === 0) {
            this.listeners.delete(eventName);
        }

        return removed;
    }

    emit(eventName, payload = {}) {
        const callbacks = this.listeners.get(eventName);

        if (!callbacks) {
            return;
        }

        for (const callback of [...callbacks]) {
            callback(payload);
        }
    }

    clear() {
        this.listeners.clear();
    }
}
