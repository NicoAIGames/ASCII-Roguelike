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
        dashButton = null,
        chargeButton = null,
        translator = null,
        onDirection,
        onWait,
        onToggleDoorAction,
        onToggleSkillAction = null,
        onCancelDoor,
        onCancelTargeting = null,
        onChangeFloor,
        onPickup = null,
        canHoldRepeat = null,
        canStepHoldRepeat = null,
        holdDelayMs = 240,
        repeatPollMs = 40,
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
        this.dashButton = dashButton;
        this.chargeButton = chargeButton;
        this.translator = translator;

        this.onDirection = onDirection;
        this.onWait = onWait;
        this.onToggleDoorAction = onToggleDoorAction;
        this.onToggleSkillAction = onToggleSkillAction;
        this.onCancelDoor = onCancelDoor;
        this.onCancelTargeting = onCancelTargeting;
        this.onChangeFloor = onChangeFloor;
        this.onPickup = onPickup;
        this.canHoldRepeat = canHoldRepeat;
        this.canStepHoldRepeat = canStepHoldRepeat;
        this.holdDelayMs = holdDelayMs;
        this.repeatPollMs = repeatPollMs;

        this.pendingDoorAction = null;
        this.pendingSkillAction = null;
        this.directionButtons = [];
        this.centerButton = null;
        this.holdDelayTimer = null;
        this.holdRepeatTimer = null;

        this.buildDpad();
        this.bindActionButtons();
    }

    t(key, fallback, params = {}) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    clearHoldTimers() {
        if (this.holdDelayTimer !== null) {
            clearTimeout(this.holdDelayTimer);
            this.holdDelayTimer = null;
        }
        if (this.holdRepeatTimer !== null) {
            clearInterval(this.holdRepeatTimer);
            this.holdRepeatTimer = null;
        }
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
                    if (this.pendingDoorAction || this.pendingSkillAction) {
                        if (this.onCancelTargeting) {
                            this.onCancelTargeting();
                        } else {
                            this.onCancelDoor?.();
                        }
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

                let movedDuringHold = false;
                let ignoreNextClick = false;
                let pointerDownActive = false;

                const endHold = (triggerIfQuickTap = false) => {
                    if (!pointerDownActive) return;
                    pointerDownActive = false;
                    this.clearHoldTimers();
                    if (triggerIfQuickTap && !movedDuringHold) {
                        this.onDirection?.(slot.dx, slot.dy);
                    }
                    movedDuringHold = false;
                };

                button.addEventListener("pointerdown", (event) => {
                    event.preventDefault?.();
                    this.clearHoldTimers();
                    pointerDownActive = true;
                    movedDuringHold = false;
                    ignoreNextClick = true;

                    this.holdDelayTimer = setTimeout(() => {
                        this.holdDelayTimer = null;
                        if (!pointerDownActive) return;
                        movedDuringHold = true;
                        this.onDirection?.(slot.dx, slot.dy);

                        if (this.canHoldRepeat?.()) {
                            this.holdRepeatTimer = setInterval(() => {
                                if (!pointerDownActive || !this.canHoldRepeat?.()) {
                                    this.clearHoldTimers();
                                    return;
                                }
                                if (this.canStepHoldRepeat?.() ?? true) {
                                    this.onDirection?.(slot.dx, slot.dy);
                                }
                            }, this.repeatPollMs);
                        }
                    }, this.holdDelayMs);
                });

                button.addEventListener("pointerup", () => endHold(true));
                button.addEventListener("pointercancel", () => endHold(false));
                button.addEventListener("pointerleave", () => endHold(false));

                button.addEventListener("click", () => {
                    if (ignoreNextClick) {
                        ignoreNextClick = false;
                        return;
                    }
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

        this.dashButton?.addEventListener("click", () => {
            this.onToggleSkillAction?.("dash");
        });

        this.chargeButton?.addEventListener("click", () => {
            this.onToggleSkillAction?.("bull_rush");
        });
    }

    setVisible(visible) {
        if (!visible) {
            this.clearHoldTimers();
        }
        this.container.hidden = !visible;
    }

    /**
     * Updates contextual button visibility, pickup item/count prompt, and D-pad door highlights.
     */
    update({
        canOpenDoor = false,
        canCloseDoor = false,
        openDoorDirections = [],
        closeDoorDirections = [],
        canDescend = false,
        canAscend = false,
        canPickup = false,
        groundItemsHere = [],
        hasDash = false,
        canDash = false,
        hasBullRush = false,
        canBullRush = false,
        doorPopupOpen = false,
        pendingDoorAction = null,
        pendingSkillAction = null,
    } = {}) {
        this.pendingDoorAction = pendingDoorAction;
        this.pendingSkillAction = pendingSkillAction;

        const showOpen =
            !doorPopupOpen &&
            (canOpenDoor || pendingDoorAction === "open_door");
        const showClose =
            !doorPopupOpen &&
            (canCloseDoor || pendingDoorAction === "close_door");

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
            if (groundItemsHere.length === 1) {
                this.pickupButton.textContent = this.t(
                    "ui.pickupBtnSingle",
                    `Pick up ${groundItemsHere[0].name}`,
                    { name: groundItemsHere[0].name },
                );
            } else if (groundItemsHere.length > 1) {
                this.pickupButton.textContent = this.t(
                    "ui.pickupBtnMultiple",
                    `Pick up ${groundItemsHere.length} items`,
                    { count: groundItemsHere.length },
                );
            } else {
                this.pickupButton.textContent = this.t("ui.pickupBtn", "Pick Up");
            }
        }

        if (this.dashButton) {
            this.dashButton.hidden = !hasDash || doorPopupOpen;
            this.dashButton.disabled = !canDash && pendingSkillAction !== "dash";
            this.dashButton.classList.toggle(
                "active",
                pendingSkillAction === "dash",
            );
        }

        if (this.chargeButton) {
            this.chargeButton.hidden = !hasBullRush || doorPopupOpen;
            this.chargeButton.disabled =
                !canBullRush && pendingSkillAction !== "bull_rush";
            this.chargeButton.classList.toggle(
                "active",
                pendingSkillAction === "bull_rush",
            );
        }

        this.contextActionsElement.hidden = !(
            showOpen ||
            showClose ||
            canDescend ||
            canAscend ||
            canPickup ||
            (hasDash && !doorPopupOpen) ||
            (hasBullRush && !doorPopupOpen)
        );

        if (this.centerButton) {
            const label =
                pendingDoorAction || pendingSkillAction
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
