/**
 * Full-screen overlay panel displaying the complete timestamped history
 * of `ActionLog` entries.
 */
export class ActionLogPanel {
    constructor({ panel, entriesElement, actionLog, translator = null }) {
        if (!panel || !entriesElement || !actionLog) {
            throw new TypeError(
                "ActionLogPanel requires a panel, entries element, and ActionLog.",
            );
        }

        this.panel = panel;
        this.entriesElement = entriesElement;
        this.actionLog = actionLog;
        this.translator = translator;
        this.isOpen = false;
    }

    /** Translates `key` via the optional translator, returning `fallback` when absent. */
    t(key, params = {}, fallback = key) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    /** Renders all entries, reveals the full-screen log panel, and scrolls to bottom. */
    open() {
        this.render();
        this.panel.hidden = false;
        this.panel.setAttribute("aria-hidden", "false");
        this.isOpen = true;
        this.scrollToBottom();
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => this.scrollToBottom());
        }
    }

    /** Scrolls the log list to show the most recent messages at the bottom. */
    scrollToBottom() {
        this.entriesElement.scrollTop = this.entriesElement.scrollHeight;
    }

    /** Hides the full-screen log panel and updates accessibility attributes. */
    close() {
        this.panel.hidden = true;
        this.panel.setAttribute("aria-hidden", "true");
        this.isOpen = false;
    }

    /** Toggles the log panel between open and closed states. */
    toggle() {
        if (this.isOpen) {
            this.close();
        } else {
            this.open();
        }
    }

    /** Populates the scrollable container with all recorded entries and scrolls to bottom. */
    render() {
        this.entriesElement.replaceChildren();

        const entries = this.actionLog.getEntries();

        if (entries.length === 0) {
            const emptyMessage = document.createElement("div");
            emptyMessage.textContent = this.t(
                "ui.noEvents",
                {},
                "No events recorded yet.",
            );
            emptyMessage.className = "action-log-message";
            this.entriesElement.appendChild(emptyMessage);
            return;
        }

        for (const entry of entries) {
            const row = document.createElement("div");
            row.className = "action-log-full-entry";

            const realTime = document.createElement("div");
            realTime.className = "action-log-time";
            const timestamp = new Date(entry.timestamp);

            realTime.textContent =
                [
                    timestamp.getFullYear(),
                    String(timestamp.getMonth() + 1).padStart(2, "0"),
                    String(timestamp.getDate()).padStart(2, "0"),
                ].join("-") +
                " " +
                [
                    String(timestamp.getHours()).padStart(2, "0"),
                    String(timestamp.getMinutes()).padStart(2, "0"),
                    String(timestamp.getSeconds()).padStart(2, "0"),
                ].join(":");

            const message = document.createElement("div");
            message.className = "action-log-message";
            message.textContent = entry.message;

            const worldTime = document.createElement("div");
            worldTime.className = "action-log-world-time";
            worldTime.textContent = this.t(
                "ui.worldTime",
                { time: entry.worldTime === null ? "—" : entry.worldTime },
                entry.worldTime === null
                    ? "World time: —"
                    : `World time: ${entry.worldTime}`,
            );

            row.append(realTime, message, worldTime);
            this.entriesElement.appendChild(row);
        }

        this.entriesElement.scrollTop = this.entriesElement.scrollHeight;
    }
}
