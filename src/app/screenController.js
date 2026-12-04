import { ActionLog } from "../ui/actionLog.js";
import { ActionLogPanel } from "../ui/actionLogPanel.js";
import { DoorDirectionSelector } from "../ui/doorDirectionSelector.js";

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

    logMessage(message, options = {}) {
        this.elements.status.textContent = message;
        this.actionLog.add(message, options);
    }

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

    returnToGameplay() {
        this.setScreen(GAME_SCREENS.GAMEPLAY);
    }

    isGameplayScreen() {
        return this.currentScreen === GAME_SCREENS.GAMEPLAY;
    }

    isDoorPopupOpen() {
        return !this.elements.doorCollisionPopup.hidden;
    }

    openDoorCollisionPopup(dx, dy) {
        this.pendingCollisionDoor = { dx, dy };
        this.elements.doorCollisionPopup.hidden = false;
        this.elements.doorPopupOpenButton.focus();
    }

    closeDoorCollisionPopup() {
        this.pendingCollisionDoor = null;
        this.elements.doorCollisionPopup.hidden = true;
    }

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

    startDoorDirectionSelection(actionId) {
        this.pendingDoorAction = actionId;
        this.doorDirectionSelector.open(actionId);
    }

    clearPendingDoorAction() {
        this.pendingDoorAction = null;
        this.doorDirectionSelector.close();
    }

    cancelDoorDirectionSelection() {
        this.doorDirectionSelector.cancel();
    }

    consumePendingDoorAction() {
        const actionId = this.pendingDoorAction;
        this.clearPendingDoorAction();
        return actionId;
    }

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
