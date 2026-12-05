/**
 * World-space 3×3 compass overlay rendered around the player tile to prompt
 * directional key selection when opening or closing a door.
 */
export class DoorDirectionSelector {
    constructor(element, { onCancel, translator = null } = {}) {
        if (!element) {
            throw new TypeError(
                "DoorDirectionSelector requires a display element.",
            );
        }

        this.element = element;
        this.onCancel = onCancel;
        this.translator = translator;

        this.active = false;
        this.action = null;

        this.directions = [
            { dx: -1, dy: -1, key: "7", arrow: "↖", slot: "top-left" },
            { dx: 0, dy: -1, key: "8", arrow: "↑", slot: "top" },
            { dx: 1, dy: -1, key: "9", arrow: "↗", slot: "top-right" },
            { dx: -1, dy: 0, key: "4", arrow: "←", slot: "left" },
            { dx: 1, dy: 0, key: "6", arrow: "→", slot: "right" },
            { dx: -1, dy: 1, key: "1", arrow: "↙", slot: "bottom-left" },
            { dx: 0, dy: 1, key: "2", arrow: "↓", slot: "bottom" },
            { dx: 1, dy: 1, key: "3", arrow: "↘", slot: "bottom-right" },
        ];

        this.build();
        this.close();
    }

    /** Constructs the 3×3 directional indicator grid with a hollow center cell. */
    build() {
        this.element.replaceChildren();
        this.element.className = "door-direction-selector";
        this.element.setAttribute("role", "presentation");

        const positions = [
            "top-left",
            "top",
            "top-right",
            "left",
            "center",
            "right",
            "bottom-left",
            "bottom",
            "bottom-right",
        ];

        for (const position of positions) {
            if (position === "center") {
                const center = document.createElement("div");
                center.className = "door-direction-center";
                center.setAttribute("aria-hidden", "true");

                this.element.appendChild(center);
                continue;
            }

            const direction = this.directions.find(
                (item) => item.slot === position,
            );

            const indicator = document.createElement("div");
            indicator.className = "door-direction-indicator";
            indicator.setAttribute("aria-hidden", "true");

            const arrow = document.createElement("span");
            arrow.className = "door-direction-arrow";
            arrow.textContent = direction.arrow;

            const key = document.createElement("span");
            key.className = "door-direction-key";
            key.textContent = direction.key;

            indicator.append(arrow, key);
            this.element.appendChild(indicator);
        }
    }

    /** Displays the directional selector configured for doors or targeted skills. */
    open(action) {
        const labelMap = {
            open_door: ["ui.doorSelectOpen", "Choose direction to open a door"],
            close_door: [
                "ui.doorSelectClose",
                "Choose direction to close a door",
            ],
            dash: ["ui.dashSelectDir", "Choose direction to Dash"],
            bull_rush: ["ui.chargeSelectDir", "Choose direction to Bull Rush"],
        };
        const config = labelMap[action];
        if (!config) {
            throw new TypeError("Invalid door direction action.");
        }

        this.action = action;
        this.active = true;

        const [labelKey, fallbackLabel] = config;

        this.element.setAttribute(
            "aria-label",
            this.translator
                ? this.translator.t(labelKey)
                : fallbackLabel,
        );

        this.element.hidden = false;
    }

    /** Hides the directional selector and resets its active state. */
    close() {
        this.active = false;
        this.action = null;
        this.element.hidden = true;
    }

    /** Closes the selector and notifies the `onCancel` callback if it was active. */
    cancel() {
        if (!this.active) return;

        this.close();
        this.onCancel?.();
    }

    /** Positions the selector centered on `(screenX, screenY)`, clamped to viewport margins. */
    updatePosition(screenX, screenY, viewportWidth, viewportHeight) {
        if (!this.active) return;

        const width = this.element.offsetWidth;
        const height = this.element.offsetHeight;

        const margin = 8;

        const left = Math.max(
            margin,
            Math.min(screenX - width / 2, viewportWidth - width - margin),
        );

        const top = Math.max(
            margin,
            Math.min(screenY - height / 2, viewportHeight - height - margin),
        );

        this.element.style.left = `${left}px`;
        this.element.style.top = `${top}px`;
    }
}
