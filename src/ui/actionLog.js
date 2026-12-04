/**
 * Stores chronological gameplay log entries and renders the most recent
 * `maxVisible` lines into the HUD's recent-events element.
 */
export class ActionLog {
    constructor(element, { maxVisible = 5 } = {}) {
        if (!element) {
            throw new TypeError("ActionLog requires a display element.");
        }

        if (!Number.isInteger(maxVisible) || maxVisible < 1) {
            throw new TypeError("maxVisible must be a positive integer.");
        }

        this.element = element;
        this.maxVisible = maxVisible;
        this.entries = [];
    }

    /** Appends a new log entry, refreshes the recent-log HUD, and returns the entry. */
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
        this.renderRecent();

        return entry;
    }

    /** Rebuilds the DOM list to display only the trailing `maxVisible` entries. */
    renderRecent() {
        this.element.replaceChildren();

        const recentEntries = this.entries.slice(-this.maxVisible);

        for (const entry of recentEntries) {
            const line = document.createElement("div");

            line.className = "action-log-entry";
            line.textContent = entry.message;

            this.element.appendChild(line);
        }
    }

    /** Returns shallow-cloned copies of all recorded log entries. */
    getEntries() {
        return this.entries.map((entry) => ({ ...entry }));
    }

    /** Removes all recorded entries and clears the HUD element. */
    clear() {
        this.entries = [];
        this.element.replaceChildren();
    }
}
