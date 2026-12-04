import { ActionLog } from "../ui/actionLog.js";
import { ActionLogPanel } from "../ui/actionLogPanel.js";
import { DoorDirectionSelector } from "../ui/doorDirectionSelector.js";
import { MobileControls } from "../ui/mobileControls.js";
import { MobileMenuPanel } from "../ui/mobileMenuPanel.js";
import { FullscreenController } from "./fullscreenController.js";
import { computeViewportProfile } from "./viewportProfile.js";

/** Identifiers for top-level UI screens managed by `ScreenController`. */
export const GAME_SCREENS = Object.freeze({
    GAMEPLAY: "gameplay",
    ACTION_LOG: "action_log",
    SETTINGS: "settings",
    MOBILE_MENU: "mobile_menu",
});

/**
 * Coordinates screen state, HUD, logs, platform layout switching, and
 * desktop/mobile interaction overlays.
 */
export class ScreenController {
    constructor({ elements, translator }) {
        this.elements = elements;
        this.translator = translator;
        this.currentScreen = GAME_SCREENS.GAMEPLAY;
        this.returnScreen = GAME_SCREENS.GAMEPLAY;

        this.pendingDoorAction = null;
        this.pendingCollisionDoor = null;

        this.onOpenDoorOption = null;
        this.viewportProfile = computeViewportProfile();

        this.actionLog = new ActionLog(elements.actionLogElement, {
            maxVisible: 5,
            timedMaxVisible: 3,
            timedDurationMs: 5000,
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

        this.mobileControls = null;
        this.mobileMenuPanel = null;
        this.fullscreenController = new FullscreenController();

        this.bindEvents();
        this.applyViewportProfile(this.viewportProfile);
    }

    /**
     * Attaches mobile touch controls, scrollable extra menu, and live
     * orientation/viewport listeners once the GameSession exists.
     */
    connectSession({ session, waveController = null, onRender }) {
        this.session = session;
        this.waveController = waveController;
        this.onRender = onRender;

        this.mobileControls = new MobileControls({
            container: this.elements.mobileControlsElement,
            dpadElement: this.elements.mobileDpadElement,
            contextActionsElement: this.elements.mobileContextActionsElement,
            openDoorButton: this.elements.mobileOpenDoorButton,
            closeDoorButton: this.elements.mobileCloseDoorButton,
            descendButton: this.elements.mobileDescendButton,
            ascendButton: this.elements.mobileAscendButton,
            translator: this.translator,
            onDirection: (dx, dy) => {
                if (waveController?.isBusy()) return;

                if (this.pendingDoorAction) {
                    const actionId = this.consumePendingDoorAction();
                    if (actionId) {
                        if (waveController) {
                            waveController.runAction(() =>
                                session.prepareDoorAction(actionId, dx, dy),
                            );
                        } else {
                            session.executeDoorAction(actionId, dx, dy);
                            onRender();
                        }
                    }
                    return;
                }

                if (waveController) {
                    waveController.runAction(() =>
                        session.prepareMovePlayer(dx, dy),
                    );
                } else {
                    session.movePlayer(dx, dy);
                    onRender();
                }
            },
            onWait: () => {
                if (waveController?.isBusy()) return;

                if (waveController) {
                    waveController.runAction(() => session.prepareWaitTurn());
                } else {
                    session.waitTurn();
                    onRender();
                }
            },
            onToggleDoorAction: (actionId) => {
                if (waveController?.isBusy()) return;

                if (this.pendingDoorAction === actionId) {
                    this.cancelDoorDirectionSelection();
                } else {
                    this.startDoorDirectionSelection(actionId);
                }
                onRender();
            },
            onCancelDoor: () => {
                this.cancelDoorDirectionSelection();
                onRender();
            },
            onChangeFloor: (direction) => {
                if (waveController?.isBusy()) return;
                session.changeFloor(direction);
                onRender();
            },
        });

        this.mobileMenuPanel = new MobileMenuPanel({
            panel: this.elements.mobileMenuPanelElement,
            contentElement: this.elements.mobileMenuContentElement,
            translator: this.translator,
            getDevState: () => ({ ...session.devState }),
            isFullscreenActive: () => this.fullscreenController.isActive(),
            onToggleRevealMap: () => {
                session.toggleRevealAll();
                onRender();
            },
            onToggleInvulnerable: () => {
                session.toggleInvulnerable();
            },
            onTeleportUpStairs: () => {
                if (waveController?.isBusy()) return;
                session.teleportToStairs("up");
                this.returnToGameplay();
                onRender();
            },
            onTeleportDownStairs: () => {
                if (waveController?.isBusy()) return;
                session.teleportToStairs("down");
                this.returnToGameplay();
                onRender();
            },
            onToggleFullscreen: async () => {
                const result = await this.fullscreenController.toggle();
                if (!result.supported) {
                    this.logMessage(
                        this.translator.t("log.fullscreenUnsupported"),
                        { category: "system" },
                    );
                }
            },
            onOpenActionLog: () => {
                this.returnScreen = GAME_SCREENS.MOBILE_MENU;
                this.setScreen(GAME_SCREENS.ACTION_LOG);
            },
            onOpenSettings: () => {
                this.logMessage(this.translator.t("log.settingsNotImplemented"), {
                    category: "system",
                });
            },
            onSelectPlaceholder: (featureName) => {
                this.logMessage(
                    this.translator.t("log.featureNotImplemented", {
                        feature: featureName,
                    }),
                    { category: "system" },
                );
            },
        });

        this.bindViewportListeners();
        this.applyViewportProfile(computeViewportProfile());
    }

    /** Attaches click handlers for desktop/shared buttons and modal door popup. */
    bindEvents() {
        const {
            settingsButton,
            actionLogButton,
            closeActionLogButton,
            doorPopupOpenButton,
            doorPopupKickButton,
            mobileMenuButton,
            closeMobileMenuButton,
        } = this.elements;

        settingsButton.addEventListener("click", () => {
            this.logMessage(this.translator.t("log.settingsNotImplemented"), {
                category: "system",
            });
        });

        actionLogButton.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.returnScreen = GAME_SCREENS.GAMEPLAY;
                this.setScreen(GAME_SCREENS.ACTION_LOG);
            }
        });

        closeActionLogButton.addEventListener("click", () => {
            this.setScreen(this.returnScreen ?? GAME_SCREENS.GAMEPLAY);
        });

        doorPopupOpenButton.addEventListener("click", () => {
            this.chooseDoorPopupOption("open");
        });

        doorPopupKickButton.addEventListener("click", () => {
            this.chooseDoorPopupOption("kick");
        });

        mobileMenuButton?.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.setScreen(GAME_SCREENS.MOBILE_MENU);
            }
        });

        closeMobileMenuButton?.addEventListener("click", () => {
            this.returnToGameplay();
        });
    }

    /** Subscribes to resize, orientation, and pointer changes for instant layout updates. */
    bindViewportListeners() {
        const handleViewportChange = () => {
            this.applyViewportProfile(computeViewportProfile());
            this.onRender?.();
        };

        window.addEventListener("resize", handleViewportChange);
        window.addEventListener("orientationchange", handleViewportChange);

        // Keep Fullscreen badge and canvas dimensions synced if exited via gesture/Esc.
        this.fullscreenController.onChange(() => {
            if (this.mobileMenuPanel?.isOpen) {
                this.mobileMenuPanel.render();
            }
            handleViewportChange();
        });

        if (typeof window.matchMedia === "function") {
            const orientationMedia = window.matchMedia(
                "(orientation: portrait)",
            );
            const pointerMedia = window.matchMedia("(pointer: coarse)");

            orientationMedia.addEventListener?.(
                "change",
                handleViewportChange,
            );
            pointerMedia.addEventListener?.("change", handleViewportChange);
        }
    }

    /**
     * Applies platform (`desktop`/`mobile`), orientation (`portrait`/`landscape`),
     * and size (`compact`/`large`) classes and toggles mobile UI behaviors.
     */
    applyViewportProfile(profile) {
        this.viewportProfile = profile;
        const { gameUI, mobileMenuButton } = this.elements;

        gameUI.classList.toggle("platform-mobile", profile.isMobile);
        gameUI.classList.toggle("platform-desktop", !profile.isMobile);
        gameUI.classList.toggle(
            "orientation-portrait",
            profile.orientation === "portrait",
        );
        gameUI.classList.toggle(
            "orientation-landscape",
            profile.orientation === "landscape",
        );
        gameUI.classList.toggle("screen-large", profile.isLargeScreen);
        gameUI.classList.toggle("screen-compact", !profile.isLargeScreen);

        // Compact mobile screens show up to 3 vanishing 5s queued log lines;
        // desktop and tablet-sized screens keep persistent recent log lines.
        this.actionLog.setTimedMode(profile.isMobile && !profile.isLargeScreen);

        if (mobileMenuButton) {
            mobileMenuButton.hidden = !profile.isMobile;
        }

        if (this.mobileControls) {
            this.mobileControls.setVisible(profile.isMobile);
        }

        if (!profile.isMobile && this.currentScreen === GAME_SCREENS.MOBILE_MENU) {
            this.returnToGameplay();
        }
    }

    /** Returns true when minimap should be drawn (desktop or tablet-sized mobile). */
    shouldRenderMinimap() {
        return !this.viewportProfile.isMobile || this.viewportProfile.isLargeScreen;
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

        if (screen === GAME_SCREENS.MOBILE_MENU) {
            this.mobileMenuPanel?.open();
        } else {
            this.mobileMenuPanel?.close();
        }

        if (isGameplay) {
            this.returnScreen = GAME_SCREENS.GAMEPLAY;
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
        if (!this.viewportProfile.isMobile) {
            this.doorDirectionSelector.open(actionId);
        }
    }

    /** Clears any pending door action and hides the directional selector. */
    clearPendingDoorAction() {
        this.pendingDoorAction = null;
        this.doorDirectionSelector.close();
    }

    /** Cancels directional selection and logs the cancellation. */
    cancelDoorDirectionSelection() {
        if (this.doorDirectionSelector.active) {
            this.doorDirectionSelector.cancel();
            return;
        }

        if (this.pendingDoorAction) {
            this.pendingDoorAction = null;
            this.logMessage(this.translator.t("log.doorCancelled"), {
                category: "door",
            });
        }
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

    /** Refreshes mobile contextual buttons and D-pad door highlights. */
    updateMobileControls(contextActions) {
        if (!this.mobileControls || !this.viewportProfile.isMobile) return;

        this.mobileControls.update({
            ...contextActions,
            pendingDoorAction: this.pendingDoorAction,
        });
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
