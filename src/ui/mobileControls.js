const DPAD_SLOTS = Object.freeze([
    { dx: -1, dy: -1, arrow: "↖", key: "northwest" },
    { dx: 0, dy: -1, arrow: "↑", key: "north" },
    { dx: 1, dy: -1, arrow: "↗", key: "northeast" },
    { dx: -1, dy: 0, arrow: "←", key: "west" },
    { center: true },
    { dx: 1, dy: 0, arrow: "→", key: "east" },
    { dx: -1, dy: 1, arrow: "↙", key: "southwest" },
    { dx: 0, dy: 1, arrow: "↓", key: "south" },
    { dx: 1, dy: 1, arrow: "↘", key: "southeast" },
]);

/**
 * Manages the mobile 8-way D-pad (with center Wait/Cancel button) and
 * contextual action buttons (Open/Close Door, Stairs Up/Down).
 */
export class MobileControls {
    constructor({
        container,
        dpadElement,
        contextActionsElement,
        openDoorButton,
        closeDoorButton,
        descendButton,
        ascendButton,
        pickupButton = null,
        translator = null,
        onDirection,
        onWait,
        onToggleDoorAction,
        onCancelDoor,
        onChangeFloor,
        onPickup = null,
    }) {
        if (!container || !dpadElement || !contextActionsElement) {
            throw new TypeError(
                "MobileControls requires container, dpadElement, and contextActionsElement.",
            );
        }

        this.container = container;
        this.dpadElement = dpadElement;
        this.contextActionsElement = contextActionsElement;
        this.openDoorButton = openDoorButton;
        this.closeDoorButton = closeDoorButton;
        this.descendButton = descendButton;
        this.ascendButton = ascendButton;
        this.pickupButton = pickupButton;
        this.translator = translator;

        this.onDirection = onDirection;
        this.onWait = onWait;
        this.onToggleDoorAction = onToggleDoorAction;
        this.onCancelDoor = onCancelDoor;
        this.onChangeFloor = onChangeFloor;
        this.onPickup = onPickup;

        this.pendingDoorAction = null;
        this.directionButtons = [];
        this.centerButton = null;

        this.buildDpad();
        this.bindActionButtons();
    }

    t(key, fallback) {
        return this.translator ? this.translator.t(key) : fallback;
    }

    buildDpad() {
        this.dpadElement.replaceChildren();
        this.directionButtons = [];

        for (const slot of DPAD_SLOTS) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "mobile-dpad-btn";

            if (slot.center) {
                button.classList.add("wait-btn");
                button.textContent = this.t("ui.wait", "Wait");
                button.setAttribute("aria-label", this.t("ui.wait", "Wait"));
                button.addEventListener("click", () => {
                    if (this.pendingDoorAction) {
                        this.onCancelDoor?.();
                    } else {
                        this.onWait?.();
                    }
                });
                this.centerButton = button;
            } else {
                button.textContent = slot.arrow;
                button.setAttribute("aria-label", slot.key);
                button.dataset.dx = String(slot.dx);
                button.dataset.dy = String(slot.dy);
                button.addEventListener("click", () => {
                    this.onDirection?.(slot.dx, slot.dy);
                });
                this.directionButtons.push({
                    button,
                    dx: slot.dx,
                    dy: slot.dy,
                });
            }

            this.dpadElement.appendChild(button);
        }
    }

    bindActionButtons() {
        this.openDoorButton?.addEventListener("click", () => {
            this.onToggleDoorAction?.("open_door");
        });

        this.closeDoorButton?.addEventListener("click", () => {
            this.onToggleDoorAction?.("close_door");
        });

        this.descendButton?.addEventListener("click", () => {
            this.onChangeFloor?.("down");
        });

        this.ascendButton?.addEventListener("click", () => {
            this.onChangeFloor?.("up");
        });

        this.pickupButton?.addEventListener("click", () => {
            this.onPickup?.();
        });
    }

    setVisible(visible) {
        this.container.hidden = !visible;
    }

    /**
     * Updates contextual button visibility and D-pad door-targeting highlights.
     */
    update({
        canOpenDoor = false,
        canCloseDoor = false,
        openDoorDirections = [],
        closeDoorDirections = [],
        canDescend = false,
        canAscend = false,
        canPickup = false,
        pendingDoorAction = null,
    } = {}) {
        this.pendingDoorAction = pendingDoorAction;

        const showOpen = canOpenDoor || pendingDoorAction === "open_door";
        const showClose = canCloseDoor || pendingDoorAction === "close_door";

        if (this.openDoorButton) {
            this.openDoorButton.hidden = !showOpen;
            this.openDoorButton.classList.toggle(
                "active",
                pendingDoorAction === "open_door",
            );
        }

        if (this.closeDoorButton) {
            this.closeDoorButton.hidden = !showClose;
            this.closeDoorButton.classList.toggle(
                "active",
                pendingDoorAction === "close_door",
            );
        }

        if (this.descendButton) {
            this.descendButton.hidden = !canDescend;
        }

        if (this.ascendButton) {
            this.ascendButton.hidden = !canAscend;
        }

        if (this.pickupButton) {
            this.pickupButton.hidden = !canPickup;
        }

        this.contextActionsElement.hidden = !(
            showOpen ||
            showClose ||
            canDescend ||
            canAscend ||
            canPickup
        );

        if (this.centerButton) {
            const label = pendingDoorAction
                ? this.t("ui.cancel", "Cancel")
                : this.t("ui.wait", "Wait");
            this.centerButton.textContent = label;
            this.centerButton.setAttribute("aria-label", label);
        }

        const highlightedDirections =
            pendingDoorAction === "open_door"
                ? openDoorDirections
                : pendingDoorAction === "close_door"
                  ? closeDoorDirections
                  : null;

        for (const item of this.directionButtons) {
            if (!highlightedDirections) {
                item.button.classList.remove("door-target", "door-muted");
                continue;
            }

            const isMatch = highlightedDirections.some(
                (dir) => dir.dx === item.dx && dir.dy === item.dy,
            );

            item.button.classList.toggle("door-target", isMatch);
            item.button.classList.toggle("door-muted", !isMatch);
        }
    }
}
