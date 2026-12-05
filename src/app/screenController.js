import { ActionLog } from "../ui/actionLog.js";
import { ActionLogPanel } from "../ui/actionLogPanel.js";
import { DoorDirectionSelector } from "../ui/doorDirectionSelector.js";
import { MobileControls } from "../ui/mobileControls.js";
import { MobileMenuPanel } from "../ui/mobileMenuPanel.js";
import { RunSummaryPanel } from "../ui/runSummaryPanel.js";
import { AttributeAllocationPanel } from "../ui/attributeAllocationPanel.js";
import { LevelUpPanel } from "../ui/levelUpPanel.js";
import { SkillScreenPanel } from "../ui/skillScreenPanel.js";
import { InventoryPanel } from "../ui/inventoryPanel.js";
import { EquipmentPanel } from "../ui/equipmentPanel.js";
import { PickupPanel } from "../ui/pickupPanel.js";
import { FullscreenController } from "./fullscreenController.js";
import { computeViewportProfile } from "./viewportProfile.js";

/** Identifiers for top-level UI screens managed by `ScreenController`. */
export const GAME_SCREENS = Object.freeze({
    MAIN_MENU: "main_menu",
    CHARACTER_CREATION: "character_creation",
    RACE_CREATION: "race_creation",
    CLASS_CREATION: "class_creation",
    ATTRIBUTE_CREATION: "attribute_creation",
    SKILL_CREATION: "skill_creation",
    GAMEPLAY: "gameplay",
    LEVEL_UP: "level_up",
    INVENTORY: "inventory",
    EQUIPMENT: "equipment",
    PICKUP: "pickup",
    ACTION_LOG: "action_log",
    SETTINGS: "settings",
    MOBILE_MENU: "mobile_menu",
    RUN_SUMMARY: "run_summary",
});

/**
 * Coordinates screen state, HUD, logs, platform layout switching, and
 * desktop/mobile interaction overlays.
 */
export class ScreenController {
    constructor({ elements, translator }) {
        this.elements = elements;
        this.translator = translator;
        this.currentScreen = GAME_SCREENS.MAIN_MENU;
        this.returnScreen = GAME_SCREENS.MAIN_MENU;

        this.session = null;
        this.waveController = null;
        this.onRender = null;
        this.lastRunSummary = null;

        this.pendingDoorAction = null;
        this.pendingSkillAction = null;
        this.pendingCollisionDoor = null;

        this.onOpenDoorOption = null;
        this.onStartNewRun = null;
        this.onQuickRestart = null;
        this.onReturnToMainMenu = null;
        this.viewportProfile = computeViewportProfile();

        this.actionLog = new ActionLog(elements.actionLogElement, {
            maxVisible: 5,
            timedMaxVisible: 3,
            timedDurationMs: 1000,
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

        this.runSummaryPanel =
            elements.runSummaryScreen && elements.runSummaryContent
                ? new RunSummaryPanel({
                      panel: elements.runSummaryScreen,
                      contentElement: elements.runSummaryContent,
                      quickRestartButton: elements.quickRestartButton,
                      mainMenuButton: elements.returnMainMenuButton,
                      translator,
                      onQuickRestart: () => this.onQuickRestart?.(),
                      onMainMenu: () => this.onReturnToMainMenu?.(),
                  })
                : null;

        this.attributeAllocationPanel = elements.attributeAllocationList
            ? new AttributeAllocationPanel({
                  pointsElement: elements.attributePointsRemaining,
                  listElement: elements.attributeAllocationList,
                  previewElement: elements.attributePreviewGrid,
                  resetButton: elements.attributeResetButton,
                  balancedButton: elements.attributeBalancedButton,
                  translator,
                  onChange: () => this.refreshCreationBadges(),
              })
            : null;

        this.skillCreationPanel = elements.skillCreationContent
            ? new SkillScreenPanel({
                  container: elements.skillCreationContent,
                  mode: "creation",
                  translator,
                  onSelectStartingSkill: () => this.refreshCreationBadges(),
              })
            : null;

        this.levelUpPanel =
            elements.levelUpScreen && elements.levelUpContent
                ? new LevelUpPanel({
                      panel: elements.levelUpScreen,
                      headerMetaElement: elements.levelUpMeta,
                      tabsElement: elements.levelUpTabs,
                      attributesTabButton: elements.levelUpTabAttributes,
                      skillsTabButton: elements.levelUpTabSkills,
                      contentElement: elements.levelUpContent,
                      previewElement: elements.levelUpPreviewGrid,
                      translator,
                      onSpendAttribute: (attributeId) => {
                          if (!this.session?.spendLevelUpAttributePoint(attributeId)) {
                              return null;
                          }
                          this.onRender?.();
                          return this.session.getRenderSnapshot();
                      },
                      onBuySkill: (skillId) => {
                          if (!this.session?.buySkill(skillId)) {
                              return null;
                          }
                          this.onRender?.();
                          return this.session.getRenderSnapshot();
                      },
                  })
                : null;

        this.inventoryPanel =
            elements.inventoryScreen && elements.inventoryList
                ? new InventoryPanel({
                      panel: elements.inventoryScreen,
                      weightElement: elements.inventoryWeight,
                      listElement: elements.inventoryList,
                      detailElement: elements.inventoryDetail,
                      handChoiceElement: elements.inventoryHandChoice,
                      translator,
                      onEquip: (instanceId, slotId = null) => {
                          if (!this.session?.equipPlayerItem(instanceId, slotId)) {
                              return null;
                          }
                          this.onRender?.();
                          return this.session.getRenderSnapshot();
                      },
                      onDrop: (instanceId) => {
                          if (!this.session?.dropPlayerItem(instanceId)) {
                              return null;
                          }
                          this.onRender?.();
                          return this.session.getRenderSnapshot();
                      },
                  })
                : null;

        this.equipmentPanel =
            elements.equipmentScreen &&
            elements.equipmentBodyList &&
            elements.equipmentRingList
                ? new EquipmentPanel({
                      panel: elements.equipmentScreen,
                      summaryElement: elements.equipmentSummary,
                      bodyListElement: elements.equipmentBodyList,
                      ringListElement: elements.equipmentRingList,
                      translator,
                      onUnequip: (slotId) => {
                          if (!this.session?.unequipPlayerSlot(slotId)) {
                              return null;
                          }
                          this.onRender?.();
                          return this.session.getRenderSnapshot();
                      },
                      onEquipToSlot: (instanceId, slotId) => {
                          if (!this.session?.equipPlayerItem(instanceId, slotId)) {
                              return null;
                          }
                          this.onRender?.();
                          return this.session.getRenderSnapshot();
                      },
                  })
                : null;

        this.pickupPanel =
            elements.pickupScreen && elements.pickupList
                ? new PickupPanel({
                      panel: elements.pickupScreen,
                      listElement: elements.pickupList,
                      pickAllButton: elements.pickupPickAllButton,
                      translator,
                      onPickItem: (instanceId) => {
                          if (!this.session?.pickupGroundItem(instanceId)) {
                              return this.session?.getRenderSnapshot() ?? null;
                          }
                          this.onRender?.();
                          return this.session.getRenderSnapshot();
                      },
                      onPickAll: () => {
                          this.session?.pickupAllGroundItems();
                          this.onRender?.();
                          return this.session?.getRenderSnapshot() ?? null;
                      },
                      onEmpty: () => {
                          this.setScreen(
                              this.returnScreen ?? GAME_SCREENS.GAMEPLAY,
                          );
                      },
                  })
                : null;
        this.refreshCreationBadges();

        this.mobileControls = null;
        this.mobileMenuPanel = null;
        this.fullscreenController = new FullscreenController();

        this.bindEvents();
        this.bindViewportListeners();
        this.applyViewportProfile(this.viewportProfile);
        this.setScreen(GAME_SCREENS.MAIN_MENU);
    }

    /**
     * Connects (or swaps) the active `GameSession` and `TickWaveController`
     * without rebinding persistent DOM listeners across Quick Restarts.
     */
    connectSession({ session, waveController = null, onRender }) {
        this.session = session;
        this.waveController = waveController;
        this.onRender = onRender;

        if (!this.mobileControls) {
            this.mobileControls = new MobileControls({
                container: this.elements.mobileControlsElement,
                dpadElement: this.elements.mobileDpadElement,
                contextActionsElement:
                    this.elements.mobileContextActionsElement,
                openDoorButton: this.elements.mobileOpenDoorButton,
                closeDoorButton: this.elements.mobileCloseDoorButton,
                descendButton: this.elements.mobileDescendButton,
                ascendButton: this.elements.mobileAscendButton,
                pickupButton: this.elements.mobilePickupButton,
                dashButton: this.elements.mobileDashButton,
                chargeButton: this.elements.mobileChargeButton,
                translator: this.translator,
                onDirection: (dx, dy) => {
                    const activeSession = this.session;
                    const activeWave = this.waveController;
                    if (
                        !activeSession ||
                        activeWave?.isBusy() ||
                        this.isDoorPopupOpen()
                    ) {
                        return;
                    }

                    if (this.pendingSkillAction) {
                        const skillId = this.consumePendingSkillAction();
                        if (skillId) {
                            if (activeWave) {
                                activeWave.runAction(() =>
                                    activeSession.prepareUseSkill(skillId, {
                                        dx,
                                        dy,
                                    }),
                                );
                            } else {
                                activeSession.executeSkillAction(skillId, {
                                    dx,
                                    dy,
                                });
                                this.onRender?.();
                            }
                        }
                        return;
                    }

                    if (this.pendingDoorAction) {
                        const actionId = this.consumePendingDoorAction();
                        if (actionId) {
                            if (activeWave) {
                                activeWave.runAction(() =>
                                    activeSession.prepareDoorAction(
                                        actionId,
                                        dx,
                                        dy,
                                    ),
                                );
                            } else {
                                activeSession.executeDoorAction(
                                    actionId,
                                    dx,
                                    dy,
                                );
                                this.onRender?.();
                            }
                        }
                        return;
                    }

                    if (activeWave) {
                        activeWave.runAction(() =>
                            activeSession.prepareMovePlayer(dx, dy),
                        );
                    } else {
                        activeSession.movePlayer(dx, dy);
                        this.onRender?.();
                    }
                },
                onWait: () => {
                    const activeSession = this.session;
                    const activeWave = this.waveController;
                    if (
                        !activeSession ||
                        activeWave?.isBusy() ||
                        this.isDoorPopupOpen()
                    ) {
                        return;
                    }

                    if (activeWave) {
                        activeWave.runAction(() =>
                            activeSession.prepareWaitTurn(),
                        );
                    } else {
                        activeSession.waitTurn();
                        this.onRender?.();
                    }
                },
                onToggleDoorAction: (actionId) => {
                    if (!this.session || this.waveController?.isBusy()) return;

                    if (this.pendingDoorAction === actionId) {
                        this.cancelDoorDirectionSelection();
                    } else {
                        this.clearPendingSkillAction();
                        this.startDoorDirectionSelection(actionId);
                    }
                    this.onRender?.();
                },
                onToggleSkillAction: (skillId) => {
                    if (!this.session || this.waveController?.isBusy()) return;

                    if (this.pendingSkillAction === skillId) {
                        this.cancelSkillDirectionSelection();
                    } else {
                        this.clearPendingDoorAction();
                        this.startSkillDirectionSelection(skillId);
                    }
                    this.onRender?.();
                },
                onCancelDoor: () => {
                    this.cancelDoorDirectionSelection();
                    this.onRender?.();
                },
                onCancelTargeting: () => {
                    this.cancelDoorDirectionSelection();
                    this.cancelSkillDirectionSelection();
                    this.onRender?.();
                },
                onChangeFloor: (direction) => {
                    if (!this.session || this.waveController?.isBusy()) return;
                    this.session.changeFloor(direction);
                    this.onRender?.();
                },
                onPickup: () => {
                    this.triggerPickup();
                },
                canHoldRepeat: () =>
                    this.isGameplayScreen() &&
                    Boolean(this.session) &&
                    !this.pendingDoorAction &&
                    !this.pendingSkillAction &&
                    !this.isDoorPopupOpen() &&
                    !this.session.hasVisibleEnemies() &&
                    !this.waveController?.activeWave?.slowActive,
                canStepHoldRepeat: () =>
                    !this.waveController ||
                    (!this.waveController.isBusy() &&
                        this.waveController.canAcceptNewTurn()),
            });
        }

        if (!this.mobileMenuPanel) {
            this.mobileMenuPanel = new MobileMenuPanel({
                panel: this.elements.mobileMenuPanelElement,
                contentElement: this.elements.mobileMenuContentElement,
                translator: this.translator,
                getDevState: () => ({
                    ...(this.session?.devState ?? {
                        revealAll: false,
                        invulnerable: false,
                    }),
                }),
                getExperienceState: () =>
                    this.session?.getRenderSnapshot()?.experience ?? {
                        level: 1,
                        unspentAttributePoints: 0,
                        unspentSkillPoints: 0,
                    },
                isFullscreenActive: () => this.fullscreenController.isActive(),
                onToggleRevealMap: () => {
                    if (!this.session) return;
                    this.session.toggleRevealAll();
                    this.onRender?.();
                },
                onToggleInvulnerable: () => {
                    this.session?.toggleInvulnerable();
                },
                onTeleportUpStairs: () => {
                    if (!this.session || this.waveController?.isBusy()) return;
                    this.session.teleportToStairs("up");
                    this.returnToGameplay();
                    this.onRender?.();
                },
                onTeleportDownStairs: () => {
                    if (!this.session || this.waveController?.isBusy()) return;
                    this.session.teleportToStairs("down");
                    this.returnToGameplay();
                    this.onRender?.();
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
                onOpenLevelUp: () => {
                    this.openLevelUpScreen(GAME_SCREENS.MOBILE_MENU);
                },
                onOpenInventory: () => {
                    this.openInventoryScreen(GAME_SCREENS.MOBILE_MENU);
                },
                onOpenEquipment: () => {
                    this.openEquipmentScreen(GAME_SCREENS.MOBILE_MENU);
                },
                onOpenActionLog: () => {
                    this.returnScreen = GAME_SCREENS.MOBILE_MENU;
                    this.setScreen(GAME_SCREENS.ACTION_LOG);
                },
                onOpenSettings: () => {
                    this.logMessage(
                        this.translator.t("log.settingsNotImplemented"),
                        { category: "system" },
                    );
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
        }

        this.applyViewportProfile(computeViewportProfile());
    }

    /** Attaches click handlers for shared, pre-run, and gameplay buttons. */
    bindEvents() {
        const {
            settingsButton,
            inventoryButton,
            closeInventoryButton,
            equipmentButton,
            closeEquipmentButton,
            closePickupButton,
            levelUpButton,
            closeLevelUpButton,
            mobileLevelUpButton,
            actionLogButton,
            closeActionLogButton,
            doorPopupOpenButton,
            doorPopupKickButton,
            doorPopupCancelButton,
            mobileMenuButton,
            closeMobileMenuButton,
            startGameButton,
            characterCreationBackButton,
            startRunButton,
            openRaceMenuButton,
            openClassMenuButton,
            openAttributesMenuButton,
            openSkillsMenuButton,
            raceSelectionBackButton,
            classSelectionBackButton,
            attributeAllocationBackButton,
            skillCreationBackButton,
            desktopDashButton,
            desktopChargeButton,
        } = this.elements;

        startGameButton?.addEventListener("click", () => {
            this.showCharacterCreation();
        });

        characterCreationBackButton?.addEventListener("click", () => {
            this.showMainMenu();
        });

        openRaceMenuButton?.addEventListener("click", () => {
            this.setScreen(GAME_SCREENS.RACE_CREATION);
            raceSelectionBackButton?.focus();
        });

        openClassMenuButton?.addEventListener("click", () => {
            this.setScreen(GAME_SCREENS.CLASS_CREATION);
            classSelectionBackButton?.focus();
        });

        openAttributesMenuButton?.addEventListener("click", () => {
            this.attributeAllocationPanel?.render();
            this.setScreen(GAME_SCREENS.ATTRIBUTE_CREATION);
            attributeAllocationBackButton?.focus();
        });

        openSkillsMenuButton?.addEventListener("click", () => {
            this.skillCreationPanel?.render(null);
            this.setScreen(GAME_SCREENS.SKILL_CREATION);
            skillCreationBackButton?.focus();
        });

        raceSelectionBackButton?.addEventListener("click", () => {
            this.showCharacterCreation();
        });

        classSelectionBackButton?.addEventListener("click", () => {
            this.showCharacterCreation();
        });

        attributeAllocationBackButton?.addEventListener("click", () => {
            this.showCharacterCreation();
        });

        skillCreationBackButton?.addEventListener("click", () => {
            this.showCharacterCreation();
        });

        desktopDashButton?.addEventListener("click", () => {
            if (!this.session || this.waveController?.isBusy()) return;
            if (this.pendingSkillAction === "dash") {
                this.cancelSkillDirectionSelection();
            } else {
                this.startSkillDirectionSelection("dash");
            }
            this.onRender?.();
        });

        desktopChargeButton?.addEventListener("click", () => {
            if (!this.session || this.waveController?.isBusy()) return;
            if (this.pendingSkillAction === "bull_rush") {
                this.cancelSkillDirectionSelection();
            } else {
                this.startSkillDirectionSelection("bull_rush");
            }
            this.onRender?.();
        });

        startRunButton?.addEventListener("click", () => {
            this.onStartNewRun?.(this.getCharacterConfig());
        });

        settingsButton?.addEventListener("click", () => {
            this.logMessage(this.translator.t("log.settingsNotImplemented"), {
                category: "system",
            });
        });

        inventoryButton?.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.openInventoryScreen(GAME_SCREENS.GAMEPLAY);
            }
        });

        closeInventoryButton?.addEventListener("click", () => {
            this.setScreen(this.returnScreen ?? GAME_SCREENS.GAMEPLAY);
        });

        equipmentButton?.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.openEquipmentScreen(GAME_SCREENS.GAMEPLAY);
            }
        });

        closeEquipmentButton?.addEventListener("click", () => {
            this.setScreen(this.returnScreen ?? GAME_SCREENS.GAMEPLAY);
        });

        closePickupButton?.addEventListener("click", () => {
            this.setScreen(this.returnScreen ?? GAME_SCREENS.GAMEPLAY);
        });

        levelUpButton?.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.openLevelUpScreen(GAME_SCREENS.GAMEPLAY);
            }
        });

        mobileLevelUpButton?.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.openLevelUpScreen(GAME_SCREENS.GAMEPLAY);
            }
        });

        closeLevelUpButton?.addEventListener("click", () => {
            this.setScreen(this.returnScreen ?? GAME_SCREENS.GAMEPLAY);
        });

        actionLogButton?.addEventListener("click", () => {
            if (this.currentScreen === GAME_SCREENS.GAMEPLAY) {
                this.returnScreen = GAME_SCREENS.GAMEPLAY;
                this.setScreen(GAME_SCREENS.ACTION_LOG);
            }
        });

        closeActionLogButton?.addEventListener("click", () => {
            this.setScreen(this.returnScreen ?? GAME_SCREENS.GAMEPLAY);
        });

        doorPopupOpenButton?.addEventListener("click", () => {
            this.chooseDoorPopupOption("open");
        });

        doorPopupKickButton?.addEventListener("click", () => {
            this.chooseDoorPopupOption("kick");
        });

        doorPopupCancelButton?.addEventListener("click", () => {
            this.closeDoorCollisionPopup();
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

    /** Returns the active Character Creation build configuration for starting a run. */
    getCharacterConfig() {
        return {
            attributes: this.attributeAllocationPanel
                ? this.attributeAllocationPanel.getAttributes()
                : undefined,
            startingSkills: this.skillCreationPanel
                ? this.skillCreationPanel.getSelectedStartingSkills()
                : [],
        };
    }

    /** Updates summary badges shown on Character Creation submenu buttons. */
    refreshCreationBadges() {
        if (
            this.elements.attributesSelectionBadge &&
            this.attributeAllocationPanel
        ) {
            this.elements.attributesSelectionBadge.textContent =
                this.attributeAllocationPanel.getSummaryLabel();
        }
        if (
            this.elements.skillsSelectionBadge &&
            this.skillCreationPanel
        ) {
            this.elements.skillsSelectionBadge.textContent =
                this.skillCreationPanel.getSummaryLabel();
        }
    }

    /** Transitions the UI to `screen`, toggling gameplay HUD visibility and overlays. */
    setScreen(screen) {
        this.currentScreen = screen;
        const isGameplay = screen === GAME_SCREENS.GAMEPLAY;
        const {
            mainMenuScreen,
            characterCreationScreen,
            raceSelectionScreen,
            classSelectionScreen,
            attributeAllocationScreen,
            skillCreationScreen,
        } = this.elements;

        this.elements.gameUI.classList.toggle("menu-open", !isGameplay);

        const staticScreens = [
            [GAME_SCREENS.MAIN_MENU, mainMenuScreen],
            [GAME_SCREENS.CHARACTER_CREATION, characterCreationScreen],
            [GAME_SCREENS.RACE_CREATION, raceSelectionScreen],
            [GAME_SCREENS.CLASS_CREATION, classSelectionScreen],
            [GAME_SCREENS.ATTRIBUTE_CREATION, attributeAllocationScreen],
            [GAME_SCREENS.SKILL_CREATION, skillCreationScreen],
        ];

        for (const [screenId, element] of staticScreens) {
            if (!element) continue;
            const visible = screen === screenId;
            element.hidden = !visible;
            element.setAttribute("aria-hidden", String(!visible));
        }

        if (screen === GAME_SCREENS.RUN_SUMMARY) {
            this.runSummaryPanel?.open(this.lastRunSummary ?? {});
        } else {
            this.runSummaryPanel?.close();
        }

        if (screen === GAME_SCREENS.LEVEL_UP && this.session) {
            this.levelUpPanel?.open(this.session.getRenderSnapshot());
        } else {
            this.levelUpPanel?.close();
        }

        if (screen === GAME_SCREENS.INVENTORY && this.session) {
            this.inventoryPanel?.open(this.session.getRenderSnapshot());
        } else {
            this.inventoryPanel?.close();
        }

        if (screen === GAME_SCREENS.EQUIPMENT && this.session) {
            this.equipmentPanel?.open(this.session.getRenderSnapshot());
        } else {
            this.equipmentPanel?.close();
        }

        if (screen === GAME_SCREENS.PICKUP && this.session) {
            this.pickupPanel?.open(this.session.getRenderSnapshot());
        } else {
            this.pickupPanel?.close();
        }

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

    /** Clears transient door popups and run log history before a new run. */
    resetTransientRunUI() {
        this.lastRunSummary = null;
        this.closeDoorCollisionPopup();
        this.clearPendingDoorAction();
        this.clearPendingSkillAction();
        this.actionLog.clear();
        if (this.elements.status) {
            this.elements.status.textContent = "";
        }
    }

    /** Opens the Main Menu screen and focuses its primary action button. */
    showMainMenu() {
        this.closeDoorCollisionPopup();
        this.clearPendingDoorAction();
        this.clearPendingSkillAction();
        this.setScreen(GAME_SCREENS.MAIN_MENU);
        this.elements.startGameButton?.focus();
    }

    /** Opens the Character Creation screen cleanly. */
    showCharacterCreation() {
        this.closeDoorCollisionPopup();
        this.clearPendingDoorAction();
        this.clearPendingSkillAction();
        this.setScreen(GAME_SCREENS.CHARACTER_CREATION);
        this.elements.startRunButton?.focus();
    }

    /** Opens the post-death Run Summary screen populated with `summary`. */
    showRunSummary(summary) {
        this.closeDoorCollisionPopup();
        this.clearPendingDoorAction();
        this.clearPendingSkillAction();
        this.lastRunSummary = summary;
        this.setScreen(GAME_SCREENS.RUN_SUMMARY);
    }

    /** Handles `close_menu` (Escape) without entering unstarted or dead runs. */
    handleBackShortcut() {
        if (
            this.currentScreen === GAME_SCREENS.RACE_CREATION ||
            this.currentScreen === GAME_SCREENS.CLASS_CREATION ||
            this.currentScreen === GAME_SCREENS.ATTRIBUTE_CREATION ||
            this.currentScreen === GAME_SCREENS.SKILL_CREATION
        ) {
            this.showCharacterCreation();
            return;
        }

        if (this.currentScreen === GAME_SCREENS.CHARACTER_CREATION) {
            this.showMainMenu();
            return;
        }

        if (
            this.currentScreen === GAME_SCREENS.INVENTORY &&
            this.inventoryPanel?.hasOpenHandChoice?.()
        ) {
            this.inventoryPanel.closeHandChoice();
            return;
        }

        if (
            this.currentScreen === GAME_SCREENS.ACTION_LOG ||
            this.currentScreen === GAME_SCREENS.MOBILE_MENU ||
            this.currentScreen === GAME_SCREENS.LEVEL_UP ||
            this.currentScreen === GAME_SCREENS.INVENTORY ||
            this.currentScreen === GAME_SCREENS.EQUIPMENT ||
            this.currentScreen === GAME_SCREENS.PICKUP
        ) {
            this.setScreen(this.returnScreen ?? GAME_SCREENS.GAMEPLAY);
        }
    }

    /** Opens the in-run Level-Up / Character Progression overlay. */
    openLevelUpScreen(returnScreen = GAME_SCREENS.GAMEPLAY) {
        if (!this.session) return;
        this.returnScreen = returnScreen;
        this.setScreen(GAME_SCREENS.LEVEL_UP);
    }

    /** Opens the player's Inventory overlay. */
    openInventoryScreen(returnScreen = GAME_SCREENS.GAMEPLAY) {
        if (!this.session) return;
        this.returnScreen = returnScreen;
        this.setScreen(GAME_SCREENS.INVENTORY);
    }

    /** Opens the player's Equipment overlay (body slots + 10 finger rings). */
    openEquipmentScreen(returnScreen = GAME_SCREENS.GAMEPLAY) {
        if (!this.session) return;
        this.returnScreen = returnScreen;
        this.setScreen(GAME_SCREENS.EQUIPMENT);
    }

    /** Opens the ground Pickup overlay listing all items at the player's feet. */
    openPickupScreen(returnScreen = GAME_SCREENS.GAMEPLAY) {
        if (!this.session) return;
        this.returnScreen = returnScreen;
        this.setScreen(GAME_SCREENS.PICKUP);
    }

    /** Instantly picks up a single item at feet (`0` ticks) or opens Pickup menu for stacks. */
    triggerPickup() {
        if (!this.session || this.waveController?.isBusy()) return;
        const items = this.session.getGroundItemsAtPlayer();
        if (items.length === 0) {
            this.session.pickupItemsAtPlayer();
            this.onRender?.();
            return;
        }
        if (items.length === 1) {
            this.session.pickupGroundItem(items[0].instanceId);
            this.onRender?.();
            return;
        }
        this.openPickupScreen(GAME_SCREENS.GAMEPLAY);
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
        this.refreshMobileControls();
    }

    /** Closes the closed-door collision dialog and clears its target offset. */
    closeDoorCollisionPopup() {
        this.pendingCollisionDoor = null;
        this.elements.doorCollisionPopup.hidden = true;
        this.refreshMobileControls();
    }

    /** Refreshes mobile context buttons using the active session state, if any. */
    refreshMobileControls() {
        if (!this.session) return;
        this.updateMobileControls(this.session.getAvailableContextActions());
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

    /**
     * Begins directional targeting for `"open_door"` or `"close_door"`, OR
     * executes immediately when exactly one matching door is adjacent.
     */
    startDoorDirectionSelection(actionId) {
        this.closeDoorCollisionPopup();

        if (this.session) {
            const context = this.session.getAvailableContextActions();
            const directions =
                actionId === "open_door"
                    ? context.openDoorDirections
                    : context.closeDoorDirections;

            if (directions?.length === 1) {
                this.clearPendingDoorAction();
                const [{ dx, dy }] = directions;
                if (this.waveController) {
                    this.waveController.runAction(() =>
                        this.session.prepareDoorAction(actionId, dx, dy),
                    );
                } else {
                    this.session.executeDoorAction(actionId, dx, dy);
                    this.onRender?.();
                }
                return;
            }
        }

        this.pendingDoorAction = actionId;
        if (!this.viewportProfile.isMobile) {
            this.doorDirectionSelector.open(actionId);
        }
    }

    /** Clears any pending door action and hides the directional selector. */
    clearPendingDoorAction() {
        this.pendingDoorAction = null;
        if (!this.pendingSkillAction) {
            this.doorDirectionSelector.close();
        }
    }

    /** Begins directional targeting for a learned active skill (`dash` or `bull_rush`). */
    startSkillDirectionSelection(skillId) {
        this.closeDoorCollisionPopup();
        this.clearPendingDoorAction();
        this.pendingSkillAction = skillId;
        if (!this.viewportProfile.isMobile) {
            this.doorDirectionSelector.open(skillId);
        }
    }

    /** Clears any pending active-skill direction targeting. */
    clearPendingSkillAction() {
        this.pendingSkillAction = null;
        if (!this.pendingDoorAction) {
            this.doorDirectionSelector.close();
        }
    }

    /** Cancels pending active-skill direction targeting. */
    cancelSkillDirectionSelection() {
        const hadPending = Boolean(this.pendingSkillAction);
        this.clearPendingSkillAction();
        if (hadPending) {
            this.logMessage(
                this.translator.t("log.doorCancelled"),
                { category: "system" },
            );
        }
    }

    /** Returns and clears the queued active-skill ID after a direction is chosen. */
    consumePendingSkillAction() {
        const skillId = this.pendingSkillAction;
        this.clearPendingSkillAction();
        return skillId;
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
            doorPopupOpen: this.isDoorPopupOpen(),
            pendingDoorAction: this.pendingDoorAction,
            pendingSkillAction: this.pendingSkillAction,
        });
    }

    /** Refreshes the HUD's dungeon title, floor level, health/stamina/mana bars, level, XP, skills hotbar, and ground loot notice. */
    updateHUD(
        dungeonInfo,
        health,
        experience = null,
        groundItemsHere = [],
        resources = null,
        contextActions = null,
    ) {
        const {
            dungeonNameElement,
            dungeonLevelElement,
            healthBarFill,
            healthNumbersElement,
            healthBarElement,
            staminaBarElement,
            staminaBarFill,
            staminaNumbersElement,
            manaBarElement,
            manaBarFill,
            manaNumbersElement,
            skillHotbar,
            desktopDashButton,
            desktopChargeButton,
            playerLevelElement,
            xpBarElement,
            xpBarFill,
            xpNumbersElement,
            levelUpButton,
            mobileLevelUpButton,
            groundLootBanner,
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

        if (resources) {
            if (staminaBarFill && staminaNumbersElement) {
                const staminaMax = Math.max(1, resources.maxStamina);
                const staminaPct = Math.max(
                    0,
                    Math.min(100, (resources.stamina / staminaMax) * 100),
                );
                staminaBarFill.style.width = `${staminaPct}%`;
                staminaNumbersElement.textContent = `${resources.stamina} / ${resources.maxStamina}`;
                staminaBarElement?.setAttribute(
                    "aria-valuemax",
                    resources.maxStamina,
                );
                staminaBarElement?.setAttribute(
                    "aria-valuenow",
                    resources.stamina,
                );
            }
            if (manaBarFill && manaNumbersElement) {
                const manaMax = Math.max(1, resources.maxMana);
                const manaPct = Math.max(
                    0,
                    Math.min(100, (resources.mana / manaMax) * 100),
                );
                manaBarFill.style.width = `${manaPct}%`;
                manaNumbersElement.textContent = `${resources.mana} / ${resources.maxMana}`;
                manaBarElement?.setAttribute("aria-valuemax", resources.maxMana);
                manaBarElement?.setAttribute("aria-valuenow", resources.mana);
            }
        }

        if (skillHotbar && contextActions) {
            const hasDash = Boolean(contextActions.hasDash);
            const hasBullRush = Boolean(contextActions.hasBullRush);
            skillHotbar.hidden = !(hasDash || hasBullRush);
            if (desktopDashButton) {
                desktopDashButton.hidden = !hasDash;
                desktopDashButton.disabled =
                    !contextActions.canDash &&
                    this.pendingSkillAction !== "dash";
                desktopDashButton.classList.toggle(
                    "active",
                    this.pendingSkillAction === "dash",
                );
            }
            if (desktopChargeButton) {
                desktopChargeButton.hidden = !hasBullRush;
                desktopChargeButton.disabled =
                    !contextActions.canBullRush &&
                    this.pendingSkillAction !== "bull_rush";
                desktopChargeButton.classList.toggle(
                    "active",
                    this.pendingSkillAction === "bull_rush",
                );
            }
        }

        if (experience) {
            const xpPercentage = Math.max(
                0,
                Math.min(
                    100,
                    (experience.xp / Math.max(1, experience.xpToNext)) * 100,
                ),
            );
            const unspentTotal =
                (experience.unspentAttributePoints ?? 0) +
                (experience.unspentSkillPoints ?? 0);

            if (playerLevelElement) {
                playerLevelElement.textContent = this.translator.t("ui.level", {
                    level: experience.level,
                });
            }
            if (xpBarFill) {
                xpBarFill.style.width = `${xpPercentage}%`;
            }
            if (xpNumbersElement) {
                xpNumbersElement.textContent = this.translator.t("ui.xpDisplay", {
                    xp: experience.xp,
                    xpToNext: experience.xpToNext,
                });
            }
            if (xpBarElement) {
                xpBarElement.setAttribute("aria-valuemax", experience.xpToNext);
                xpBarElement.setAttribute("aria-valuenow", experience.xp);
            }
            if (levelUpButton) {
                levelUpButton.classList.toggle("has-points", unspentTotal > 0);
            }
            if (mobileLevelUpButton) {
                mobileLevelUpButton.hidden = unspentTotal <= 0;
                mobileLevelUpButton.textContent =
                    unspentTotal > 0
                        ? this.translator.t("ui.levelUpBadge", {
                              count: unspentTotal,
                          })
                        : this.translator.t("ui.levelUp");
            }
        }

        if (groundLootBanner) {
            if (!groundItemsHere || groundItemsHere.length === 0) {
                groundLootBanner.hidden = true;
                groundLootBanner.textContent = "";
            } else if (groundItemsHere.length === 1) {
                const item = groundItemsHere[0];
                groundLootBanner.hidden = false;
                groundLootBanner.textContent = this.translator.t(
                    "ui.groundSingle",
                    {
                        glyph: item.glyph,
                        name: item.name,
                    },
                );
            } else {
                groundLootBanner.hidden = false;
                groundLootBanner.textContent = this.translator.t(
                    "ui.groundMultiple",
                    {
                        count: groundItemsHere.length,
                    },
                );
            }
        }
    }
}
