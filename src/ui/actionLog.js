/**
 * Maintains the chronological run log and renders recent messages on the HUD.
 * Supports both persistent mode (desktop / tablet) and timed-queue mode
 * (compact mobile screens: up to `maxVisible` entries for `durationMs`, queued FIFO).
 */
export class ActionLog {
    constructor(
        element,
        {
            maxVisible = 5,
            timedMode = false,
            timedMaxVisible = 3,
            timedDurationMs = 5000,
            schedule = (fn, ms) => setTimeout(fn, ms),
            cancelSchedule = (id) => clearTimeout(id),
        } = {},
    ) {
        if (!element) {
            throw new TypeError("ActionLog requires a display element.");
        }

        if (!Number.isInteger(maxVisible) || maxVisible < 1) {
            throw new TypeError("maxVisible must be a positive integer.");
        }

        if (!Number.isInteger(timedMaxVisible) || timedMaxVisible < 1) {
            throw new TypeError("timedMaxVisible must be a positive integer.");
        }

        if (
            typeof timedDurationMs !== "number" ||
            !Number.isFinite(timedDurationMs) ||
            timedDurationMs <= 0
        ) {
            throw new RangeError("timedDurationMs must be positive.");
        }

        this.element = element;
        this.maxVisible = maxVisible;
        this.timedMode = Boolean(timedMode);
        this.timedMaxVisible = timedMaxVisible;
        this.timedDurationMs = timedDurationMs;
        this.schedule = schedule;
        this.cancelSchedule = cancelSchedule;

        this.entries = [];
        this.activeTimedEntries = [];
        this.pendingTimedEntries = [];
    }

    /**
     * Switches between persistent recent lines (desktop/tablet) and queued
     * auto-vanishing lines (compact mobile).
     */
    setTimedMode(enabled) {
        const next = Boolean(enabled);
        if (this.timedMode === next) return;

        this.clearTimedTimers();
        this.activeTimedEntries = [];
        this.pendingTimedEntries = [];
        this.timedMode = next;
        this.renderRecent();
    }

    /**
     * Appends an event to the chronological log and updates the visible overlay.
     */
    add(message, { worldTime = null, category = "general" } = {}) {
        if (typeof message !== "string" || !message.trim()) {
            throw new TypeError("Log message must be a non-empty string.");
        }

        const entry = {
            id: this.entries.length,
            message,
            timestamp: Date.now(),
            worldTime,
            category,
        };

        this.entries.push(entry);

        if (this.timedMode) {
            this.enqueueTimedEntry(entry);
        } else {
            this.renderRecent();
        }

        return entry;
    }

    enqueueTimedEntry(entry) {
        if (this.activeTimedEntries.length < this.timedMaxVisible) {
            this.activateTimedEntry(entry);
        } else {
            this.pendingTimedEntries.push(entry);
        }

        this.renderRecent();
    }

    activateTimedEntry(entry) {
        const record = { entry, timerId: null };

        record.timerId = this.schedule(() => {
            this.expireTimedEntry(record);
        }, this.timedDurationMs);

        this.activeTimedEntries.push(record);
    }

    expireTimedEntry(record) {
        const index = this.activeTimedEntries.indexOf(record);
        if (index === -1) return;

        this.activeTimedEntries.splice(index, 1);

        while (
            this.activeTimedEntries.length < this.timedMaxVisible &&
            this.pendingTimedEntries.length > 0
        ) {
            const nextEntry = this.pendingTimedEntries.shift();
            this.activateTimedEntry(nextEntry);
        }

        this.renderRecent();
    }

    clearTimedTimers() {
        for (const record of this.activeTimedEntries) {
            if (record.timerId !== null) {
                this.cancelSchedule(record.timerId);
            }
        }
    }

    /** Renders recent visible entries inside the HUD overlay. */
    renderRecent() {
        this.element.replaceChildren();

        const visibleEntries = this.timedMode
            ? this.activeTimedEntries.map((record) => record.entry)
            : this.entries.slice(-this.maxVisible);

        for (const entry of visibleEntries) {
            const line = document.createElement("div");

            line.className = "action-log-entry";
            line.textContent = entry.message;

            this.element.appendChild(line);
        }
    }

    /** Returns shallow clones of all recorded entries in chronological order. */
    getEntries() {
        return this.entries.map((entry) => ({ ...entry }));
    }

    /** Clears all recorded entries, timers, and rendered lines. */
    clear() {
        this.clearTimedTimers();
        this.activeTimedEntries = [];
        this.pendingTimedEntries = [];
        this.entries = [];
        this.element.replaceChildren();
    }

    /** Cancels pending timers without wiping history (for clean teardown). */
    destroy() {
        this.clearTimedTimers();
        this.activeTimedEntries = [];
        this.pendingTimedEntries = [];
    }
}
