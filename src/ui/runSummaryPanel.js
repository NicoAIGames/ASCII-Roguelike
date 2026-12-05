/**
 * Renders the end-of-run statistics and cause-of-death summary overlay and
 * wires its Quick Restart / Main Menu actions.
 */
export class RunSummaryPanel {
    constructor({
        panel,
        contentElement,
        quickRestartButton,
        mainMenuButton,
        translator = null,
        onQuickRestart,
        onMainMenu,
    }) {
        if (!panel || !contentElement) {
            throw new TypeError(
                "RunSummaryPanel requires panel and contentElement.",
            );
        }

        this.panel = panel;
        this.contentElement = contentElement;
        this.quickRestartButton = quickRestartButton;
        this.mainMenuButton = mainMenuButton;
        this.translator = translator;
        this.onQuickRestart = onQuickRestart;
        this.onMainMenu = onMainMenu;
        this.isOpen = false;

        this.quickRestartButton?.addEventListener("click", () => {
            this.onQuickRestart?.();
        });

        this.mainMenuButton?.addEventListener("click", () => {
            this.onMainMenu?.();
        });
    }

    t(key, fallback) {
        return this.translator ? this.translator.t(key) : fallback;
    }

    /** Opens the summary overlay populated from `summary`. */
    open(summary) {
        this.render(summary);
        this.panel.hidden = false;
        this.panel.setAttribute("aria-hidden", "false");
        this.isOpen = true;
        this.quickRestartButton?.focus();
    }

    /** Hides the summary overlay cleanly. */
    close() {
        this.panel.hidden = true;
        this.panel.setAttribute("aria-hidden", "true");
        this.isOpen = false;
    }

    /** Renders cause of death and run stats into `contentElement`. */
    render(summary = {}) {
        this.contentElement.replaceChildren();

        const causeBox = document.createElement("div");
        causeBox.className = "run-summary-cause";

        const causeLabel = document.createElement("div");
        causeLabel.className = "run-summary-cause-label";
        causeLabel.textContent = this.t("ui.causeOfDeath", "Cause of Death");

        const causeValue = document.createElement("div");
        causeValue.className = "run-summary-cause-value";
        causeValue.textContent =
            summary.causeOfDeath ||
            this.t("death.unknown", "Defeated in the dungeon");

        causeBox.append(causeLabel, causeValue);
        this.contentElement.appendChild(causeBox);

        const statsGrid = document.createElement("dl");
        statsGrid.className = "run-summary-grid";

        const rows = [
            {
                label: this.t("ui.lastWorldTime", "World Time"),
                value: String(summary.lastWorldTime ?? 0),
            },
            {
                label: this.t("ui.deepestLevel", "Deepest Level"),
                value: String(summary.deepestLevel ?? 1),
            },
            {
                label: this.t("ui.turnsTaken", "Turns Taken"),
                value: String(summary.turnsTaken ?? 0),
            },
            {
                label: this.t("ui.enemiesDefeated", "Enemies Defeated"),
                value: String(summary.enemiesDefeated ?? 0),
            },
            {
                label: this.t("ui.damageDealt", "Damage Dealt"),
                value: String(summary.damageDealt ?? 0),
            },
            {
                label: this.t("ui.damageTaken", "Damage Taken"),
                value: String(summary.damageTaken ?? 0),
            },
            {
                label: this.t("ui.tilesExplored", "Tiles Explored"),
                value: String(summary.tilesExplored ?? 0),
            },
            {
                label: this.t("ui.doorsOpened", "Doors Opened"),
                value: String(summary.doorsOpened ?? 0),
            },
            {
                label: this.t("ui.seed", "Seed"),
                value: String(summary.worldSeed ?? "—"),
                mono: true,
            },
        ];

        for (const row of rows) {
            const item = document.createElement("div");
            item.className = "run-summary-stat";
            if (row.mono) {
                item.classList.add("is-wide");
            }

            const dt = document.createElement("dt");
            dt.textContent = row.label;

            const dd = document.createElement("dd");
            dd.textContent = row.value;
            if (row.mono) {
                dd.classList.add("is-monospace");
            }

            item.append(dt, dd);
            statsGrid.appendChild(item);
        }

        this.contentElement.appendChild(statsGrid);
    }
}
