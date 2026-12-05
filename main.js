/**
 * Application entry point: loads data definitions, wires UI overlays,
 * initializes the `GameSession`, and connects keyboard/touch input.
 */
import { DUNGEON_GLYPHS } from "./src/world/dungeonGenerator.js";
import { DungeonRenderer } from "./src/ui/dungeonRenderer.js";
import { MinimapRenderer } from "./src/ui/minimapRenderer.js";
import { GameSettings } from "./src/config/gameSettings.js";
import { Translator } from "./src/i18n/translator.js";
import { loadTerrainRegistry, loadEnemyArchetypes } from "./src/app/dataLoader.js";
import { GameSession } from "./src/app/gameSession.js";
import { ScreenController } from "./src/app/screenController.js";
import { TickWaveController } from "./src/app/tickWaveController.js";
import { attachGameInput } from "./src/app/inputController.js";

/** Collects all required DOM elements used by the game canvas and UI layers. */
function collectElements() {
    return {
        canvas: document.getElementById("game-canvas"),
        status: document.getElementById("status"),
        actionLogElement: document.getElementById("recent-action-log"),
        settingsButton: document.getElementById("settings-button"),
        inventoryButton: document.getElementById("inventory-button"),
        closeInventoryButton: document.getElementById("close-inventory"),
        inventoryScreen: document.getElementById("inventory-screen"),
        inventoryWeight: document.getElementById("inventory-weight"),
        inventoryDetail: document.getElementById("inventory-detail"),
        inventoryHandChoice: document.getElementById("inventory-hand-choice"),
        inventoryList: document.getElementById("inventory-list"),
        equipmentButton: document.getElementById("equipment-button"),
        closeEquipmentButton: document.getElementById("close-equipment"),
        equipmentScreen: document.getElementById("equipment-screen"),
        equipmentSummary: document.getElementById("equipment-summary"),
        equipmentBodyList: document.getElementById("equipment-body-list"),
        equipmentRingList: document.getElementById("equipment-ring-list"),
        pickupScreen: document.getElementById("pickup-screen"),
        closePickupButton: document.getElementById("close-pickup"),
        pickupPickAllButton: document.getElementById("pickup-pick-all"),
        pickupList: document.getElementById("pickup-list"),
        groundLootBanner: document.getElementById("ground-loot-banner"),
        levelUpButton: document.getElementById("level-up-button"),
        closeLevelUpButton: document.getElementById("close-level-up"),
        mobileLevelUpButton: document.getElementById("mobile-level-up-button"),
        levelUpScreen: document.getElementById("level-up-screen"),
        levelUpMeta: document.getElementById("level-up-meta"),
        levelUpTabs: document.getElementById("level-up-tabs"),
        levelUpTabAttributes: document.getElementById(
            "level-up-tab-attributes",
        ),
        levelUpTabSkills: document.getElementById("level-up-tab-skills"),
        levelUpContent: document.getElementById("level-up-content"),
        levelUpPreviewGrid: document.getElementById("level-up-preview-grid"),
        playerLevelElement: document.getElementById("player-level"),
        xpBarElement: document.getElementById("xp-bar"),
        xpBarFill: document.getElementById("xp-bar-fill"),
        xpNumbersElement: document.getElementById("xp-numbers"),
        actionLogButton: document.getElementById("action-log-button"),
        actionLogPanelElement: document.getElementById("action-log-panel"),
        actionLogEntries: document.getElementById("action-log-entries"),
        closeActionLogButton: document.getElementById("close-action-log"),
        gameUI: document.getElementById("game-ui"),
        minimapCanvas: document.getElementById("minimap"),
        dungeonNameElement: document.getElementById("dungeon-name"),
        dungeonLevelElement: document.getElementById("dungeon-level"),
        healthBarElement: document.getElementById("health-bar"),
        healthBarFill: document.getElementById("health-bar-fill"),
        healthNumbersElement: document.getElementById("health-numbers"),
        staminaBarElement: document.getElementById("stamina-bar"),
        staminaBarFill: document.getElementById("stamina-bar-fill"),
        staminaNumbersElement: document.getElementById("stamina-numbers"),
        manaBarElement: document.getElementById("mana-bar"),
        manaBarFill: document.getElementById("mana-bar-fill"),
        manaNumbersElement: document.getElementById("mana-numbers"),
        skillHotbar: document.getElementById("skill-hotbar"),
        desktopDashButton: document.getElementById("desktop-dash-btn"),
        desktopChargeButton: document.getElementById("desktop-charge-btn"),
        doorDirectionSelectorElement: document.getElementById(
            "door-direction-selector",
        ),
        doorCollisionPopup: document.getElementById("door-collision-popup"),
        doorPopupOpenButton: document.getElementById("door-popup-open"),
        doorPopupKickButton: document.getElementById("door-popup-kick"),
        doorPopupCancelButton: document.getElementById("door-popup-cancel"),
        mobileControlsElement: document.getElementById("mobile-controls"),
        mobileDpadElement: document.getElementById("mobile-dpad"),
        mobileContextActionsElement: document.getElementById(
            "mobile-context-actions",
        ),
        mobileOpenDoorButton: document.getElementById("mobile-open-door-btn"),
        mobileCloseDoorButton: document.getElementById("mobile-close-door-btn"),
        mobileDescendButton: document.getElementById("mobile-descend-btn"),
        mobileAscendButton: document.getElementById("mobile-ascend-btn"),
        mobilePickupButton: document.getElementById("mobile-pickup-btn"),
        mobileDashButton: document.getElementById("mobile-dash-btn"),
        mobileChargeButton: document.getElementById("mobile-charge-btn"),
        mobileMenuButton: document.getElementById("mobile-menu-button"),
        mobileMenuPanelElement: document.getElementById("mobile-menu-panel"),
        mobileMenuContentElement: document.getElementById(
            "mobile-menu-content",
        ),
        closeMobileMenuButton: document.getElementById("close-mobile-menu"),
        mainMenuScreen: document.getElementById("main-menu-screen"),
        startGameButton: document.getElementById("start-game-button"),
        characterCreationScreen: document.getElementById(
            "character-creation-screen",
        ),
        characterCreationBackButton: document.getElementById(
            "character-creation-back",
        ),
        openRaceMenuButton: document.getElementById("open-race-menu-button"),
        openClassMenuButton: document.getElementById("open-class-menu-button"),
        openAttributesMenuButton: document.getElementById(
            "open-attributes-menu-button",
        ),
        attributesSelectionBadge: document.getElementById(
            "attributes-selection-badge",
        ),
        openSkillsMenuButton: document.getElementById("open-skills-menu-button"),
        skillsSelectionBadge: document.getElementById("skills-selection-badge"),
        raceSelectionScreen: document.getElementById("race-selection-screen"),
        raceSelectionBackButton: document.getElementById("race-selection-back"),
        classSelectionScreen: document.getElementById("class-selection-screen"),
        classSelectionBackButton: document.getElementById(
            "class-selection-back",
        ),
        attributeAllocationScreen: document.getElementById(
            "attribute-allocation-screen",
        ),
        attributeAllocationBackButton: document.getElementById(
            "attribute-allocation-back",
        ),
        skillCreationScreen: document.getElementById("skill-creation-screen"),
        skillCreationBackButton: document.getElementById("skill-creation-back"),
        skillCreationContent: document.getElementById("skill-creation-content"),
        attributePointsRemaining: document.getElementById(
            "attribute-points-remaining",
        ),
        attributeBalancedButton: document.getElementById(
            "attribute-balanced-button",
        ),
        attributeResetButton: document.getElementById("attribute-reset-button"),
        attributeAllocationList: document.getElementById(
            "attribute-allocation-list",
        ),
        attributePreviewGrid: document.getElementById("attribute-preview-grid"),
        startRunButton: document.getElementById("start-run-button"),
        runSummaryScreen: document.getElementById("run-summary-screen"),
        runSummaryContent: document.getElementById("run-summary-content"),
        quickRestartButton: document.getElementById("quick-restart-button"),
        returnMainMenuButton: document.getElementById(
            "return-main-menu-button",
        ),
    };
}

/** Bootstraps registries, UI overlays, input listeners, and the pre-run menu flow. */
async function initializeGame() {
    const elements = collectElements();
    const settings = new GameSettings();
    const translator = new Translator({ locale: settings.locale });

    translator.applyToDom(document);

    const screenController = new ScreenController({ elements, translator });
    screenController.logMessage(translator.t("log.loadingTerrain"), {
        category: "system",
    });

    const terrainRegistry = await loadTerrainRegistry();
    const enemyArchetypeRegistry = await loadEnemyArchetypes();

    const renderer = new DungeonRenderer(elements.canvas, DUNGEON_GLYPHS);
    const minimapRenderer = new MinimapRenderer(elements.minimapCanvas);

    let activeSession = null;
    let activeWaveController = null;
    let lastCharacterConfig = {};

    function render() {
        if (!activeSession) {
            renderer.clear();
            return;
        }

        const snapshot = activeSession.getRenderSnapshot();
        const contextActions = activeSession.getAvailableContextActions();

        screenController.updateHUD(
            snapshot.dungeonInfo,
            snapshot.health,
            snapshot.experience,
            snapshot.groundItemsHere,
            snapshot.resources,
            contextActions,
        );

        renderer.render(
            snapshot.world,
            snapshot.playerPosition,
            snapshot.enemies,
            {
                visibleTiles: snapshot.visibleTiles,
                exploredTiles: snapshot.exploredTiles,
                groundItems: snapshot.groundItems,
                revealAll: snapshot.revealAll,
            },
        );

        screenController.updateDoorSelectorPosition(
            renderer,
            snapshot.playerPosition,
        );

        screenController.updateMobileControls(contextActions);

        if (screenController.shouldRenderMinimap()) {
            minimapRenderer.render(
                snapshot.world,
                snapshot.playerPosition,
                snapshot.visibleTiles,
                snapshot.exploredTiles,
                renderer.getViewportBounds(),
            );
        }
    }

    function startNewRun(characterConfig = lastCharacterConfig) {
        lastCharacterConfig = { ...characterConfig };
        activeWaveController?.cancel();
        screenController.resetTransientRunUI();
        renderer.resetCamera();

        const session = new GameSession({
            terrainRegistry,
            enemyArchetypeRegistry,
            settings,
            translator,
            characterConfig: lastCharacterConfig,
            onLog: (message, options) =>
                screenController.logMessage(message, options),
            onDoorCollision: (dx, dy) =>
                screenController.openDoorCollisionPopup(dx, dy),
            onFloorChanged: () => {
                screenController.closeDoorCollisionPopup();
                screenController.clearPendingDoorAction();
            },
            onPlayerDefeated: (summary) => {
                activeWaveController?.cancel();
                render();
                screenController.showRunSummary(summary);
            },
        });

        const waveController = new TickWaveController({
            session,
            settings,
            onRender: render,
        });

        activeSession = session;
        activeWaveController = waveController;

        screenController.connectSession({
            session,
            waveController,
            onRender: render,
        });
        screenController.returnToGameplay();

        render();
        session.log("log.dungeonGenerated", {}, { category: "system" });
    }

    function returnToMainMenu() {
        activeWaveController?.cancel();
        activeSession = null;
        activeWaveController = null;
        screenController.resetTransientRunUI();
        screenController.connectSession({
            session: null,
            waveController: null,
            onRender: render,
        });
        screenController.showMainMenu();
        render();
    }

    screenController.onStartNewRun = (config) => startNewRun(config);
    screenController.onQuickRestart = () => startNewRun(lastCharacterConfig);
    screenController.onReturnToMainMenu = () => returnToMainMenu();
    screenController.onOpenDoorOption = (dx, dy) => {
        if (!activeSession || activeWaveController?.isBusy()) return;
        activeWaveController.runAction(() =>
            activeSession.prepareDoorAction("open_door", dx, dy),
        );
    };

    renderer.onResize = render;

    attachGameInput({
        keybindings: settings.keybindings,
        screenController,
        getGameSession: () => activeSession,
        getWaveController: () => activeWaveController,
        translator,
        onRender: render,
    });

    window.addEventListener("error", (event) => {
        const message =
            event.error?.message ?? event.message ?? "Unknown runtime error";
        if (activeSession) {
            activeSession.logError(message);
        } else {
            screenController.logMessage(message, { category: "system" });
        }
    });

    window.addEventListener("unhandledrejection", (event) => {
        const reason = event.reason;
        const message =
            reason instanceof Error
                ? reason.message
                : String(reason ?? "Unhandled promise rejection");
        if (activeSession) {
            activeSession.logError(message);
        } else {
            screenController.logMessage(message, { category: "system" });
        }
    });

    screenController.showMainMenu();
    render();
}

initializeGame().catch((error) => {
    console.error(error);
    const status = document.getElementById("status");
    if (status) {
        status.textContent = `Game initialization failed: ${error.message}`;
    }
});
