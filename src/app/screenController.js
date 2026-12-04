import { ActionLog } from "../ui/actionLog.js";
import { ActionLogPanel } from "../ui/actionLogPanel.js";
import { DoorDirectionSelector } from "../ui/doorDirectionSelector.js";

/** Identifiers for top-level UI screens managed by `ScreenController`. */
export const GAME_SCREENS = Object.freeze({
    GAMEPLAY: "gameplay",
    ACTION_LOG: "action_log",
    SETTINGS: "settings",
});

/**
 * Coordinates screen state, HUD, logs, and door-interaction overlays.
 */
export class ScreenController {
    constructor({ elements, translator }) {
        this.elements = elements;
        this.translator = translator;
        this.currentScreen = GAME_SCREENS.GAMEPLAY;

        this.pendingDoorAction = null;
        this.pendingCollisionDoor = null;

        this.onOpenDoorOption = null;

        this.actionLog = new ActionLog(elements.actionLogElement, {
            maxVisible: 5,
        });

        this.actionLogPanel = new ActionLogPanel({
            panel: elements.actionLogPanelElement,
            entriesElement: elements.actionLogEntries,
            actionLog: this.actionLog,
            translator,
        });

        this.doorDirectionSelector = new DoorDirectionSelector(
            elements.doorDirectionSelectorElement,
            {
                translator,
                onCancel: () => {
                    this.pendingDoorAction = null;
                    this.logMessage(translator.t("log.doorCancelled"), {
                        category: "door",
                    });
                },
            },
        );

        this.bindEvents();
    }

    /** Attaches click handlers for HUD buttons, log panel close, and door popup options. */
    bindEvents() {
        const {
            settingsButton,
            actionLogButton,
            closeActionLogButton,
            doorPopupOpenButton,
            doorPopupKickButton,
        } = this.elements;

        settingsButton.addEventListener("click", () => {
            this.logMessage(this.translator.t("log.settingsNotImplemented"), {
                category: "system",
            });
        });

        actionLogButton.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.setScreen(GAME_SCREENS.ACTION_LOG);
            }
        });

        closeActionLogButton.addEventListener("click", () => {
            this.returnToGameplay();
        });

        doorPopupOpenButton.addEventListener("click", () => {
            this.chooseDoorPopupOption("open");
        });

        doorPopupKickButton.addEventListener("click", () => {
            this.chooseDoorPopupOption("kick");
        });
    }

    /** Updates the status text element and appends an entry to the action log. */
    logMessage(message, options = {}) {
        this.elements.status.textContent = message;
        this.actionLog.add(message, options);
    }

    /** Transitions the UI to `screen`, toggling gameplay HUD visibility and overlays. */
    setScreen(screen) {
        this.currentScreen = screen;
        const isGameplay = screen === GAME_SCREENS.GAMEPLAY;

        this.elements.gameUI.classList.toggle("menu-open", !isGameplay);

        if (screen === GAME_SCREENS.ACTION_LOG) {
            this.actionLogPanel.open();
        } else {
            this.actionLogPanel.close();
        }
    }

    /** Restores the main gameplay screen. */
    returnToGameplay() {
        this.setScreen(GAME_SCREENS.GAMEPLAY);
    }

    /** Returns true when gameplay is active (no full-screen menu open). */
    isGameplayScreen() {
        return this.currentScreen === GAME_SCREENS.GAMEPLAY;
    }

    /** Returns true while the closed-door collision dialog is visible. */
    isDoorPopupOpen() {
        return !this.elements.doorCollisionPopup.hidden;
    }

    /** Opens the closed-door collision dialog for the door at relative offset `(dx, dy)`. */
    openDoorCollisionPopup(dx, dy) {
        this.pendingCollisionDoor = { dx, dy };
        this.elements.doorCollisionPopup.hidden = false;
        this.elements.doorPopupOpenButton.focus();
    }

    /** Closes the closed-door collision dialog and clears its target offset. */
    closeDoorCollisionPopup() {
        this.pendingCollisionDoor = null;
        this.elements.doorCollisionPopup.hidden = true;
    }

    /** Dispatches the selected `"open"` or `"kick"` action for the pending door collision. */
    chooseDoorPopupOption(option) {
        if (!this.pendingCollisionDoor) return;

        const { dx, dy } = this.pendingCollisionDoor;
        this.closeDoorCollisionPopup();

        if (option === "open") {
            this.clearPendingDoorAction();
            this.onOpenDoorOption?.(dx, dy);
            return;
        }

        if (option === "kick") {
            this.logMessage(this.translator.t("log.kickNotImplemented"), {
                category: "door",
            });
        }
    }

    /** Begins directional targeting for `"open_door"` or `"close_door"`. */
    startDoorDirectionSelection(actionId) {
        this.pendingDoorAction = actionId;
        this.doorDirectionSelector.open(actionId);
    }

    /** Clears any pending door action and hides the directional selector. */
    clearPendingDoorAction() {
        this.pendingDoorAction = null;
        this.doorDirectionSelector.close();
    }

    /** Cancels directional selection and logs the cancellation. */
    cancelDoorDirectionSelection() {
        this.doorDirectionSelector.cancel();
    }

    /** Returns and clears the queued door action ID after a direction is chosen. */
    consumePendingDoorAction() {
        const actionId = this.pendingDoorAction;
        this.clearPendingDoorAction();
        return actionId;
    }

    /** Keeps the world-space door selector centered over the player's current screen tile. */
    updateDoorSelectorPosition(renderer, playerPosition) {
        if (!this.doorDirectionSelector.active) return;

        const screenPosition = renderer.getTileScreenPosition(
            playerPosition.x,
            playerPosition.y,
        );

        this.doorDirectionSelector.updatePosition(
            screenPosition.x,
            screenPosition.y,
            window.innerWidth,
            window.innerHeight,
        );
    }

    /** Refreshes the HUD's dungeon title, floor level, and player health bar. */
    updateHUD(dungeonInfo, health) {
        const {
            dungeonNameElement,
            dungeonLevelElement,
            healthBarFill,
            healthNumbersElement,
            healthBarElement,
        } = this.elements;

        const percentage = Math.max(
            0,
            Math.min(100, (health.current / health.maximum) * 100),
        );

        dungeonNameElement.textContent = this.translator.t(dungeonInfo.nameKey);
        dungeonLevelElement.textContent = this.translator.t(
            "ui.dungeonLevel",
            { level: dungeonInfo.level },
        );

        healthBarFill.style.width = `${percentage}%`;
        healthNumbersElement.textContent = `${health.current} / ${health.maximum}`;
        healthBarElement.setAttribute("aria-valuemax", health.maximum);
        healthBarElement.setAttribute("aria-valuenow", health.current);
    }
}
