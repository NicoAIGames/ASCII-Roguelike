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
        doorDirectionSelectorElement: document.getElementById(
            "door-direction-selector",
        ),
        doorCollisionPopup: document.getElementById("door-collision-popup"),
        doorPopupOpenButton: document.getElementById("door-popup-open"),
        doorPopupKickButton: document.getElementById("door-popup-kick"),
        mobileControlsElement: document.getElementById("mobile-controls"),
        mobileDpadElement: document.getElementById("mobile-dpad"),
        mobileContextActionsElement: document.getElementById(
            "mobile-context-actions",
        ),
        mobileOpenDoorButton: document.getElementById("mobile-open-door-btn"),
        mobileCloseDoorButton: document.getElementById("mobile-close-door-btn"),
        mobileDescendButton: document.getElementById("mobile-descend-btn"),
        mobileAscendButton: document.getElementById("mobile-ascend-btn"),
        mobileMenuButton: document.getElementById("mobile-menu-button"),
        mobileMenuPanelElement: document.getElementById("mobile-menu-panel"),
        mobileMenuContentElement: document.getElementById(
            "mobile-menu-content",
        ),
        closeMobileMenuButton: document.getElementById("close-mobile-menu"),
    };
}

/** Bootstraps registries, world state, renderers, and input listeners. */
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

    const session = new GameSession({
        terrainRegistry,
        enemyArchetypeRegistry,
        settings,
        translator,
        onLog: (message, options) =>
            screenController.logMessage(message, options),
        onDoorCollision: (dx, dy) =>
            screenController.openDoorCollisionPopup(dx, dy),
        onFloorChanged: () => {
            screenController.closeDoorCollisionPopup();
            screenController.clearPendingDoorAction();
        },
    });

    function render() {
        const snapshot = session.getRenderSnapshot();

        screenController.updateHUD(snapshot.dungeonInfo, snapshot.health);

        renderer.render(
            snapshot.world,
            snapshot.playerPosition,
            snapshot.enemies,
            {
                visibleTiles: snapshot.visibleTiles,
                exploredTiles: snapshot.exploredTiles,
                revealAll: snapshot.revealAll,
            },
        );

        screenController.updateDoorSelectorPosition(
            renderer,
            snapshot.playerPosition,
        );

        screenController.updateMobileControls(
            session.getAvailableContextActions(),
        );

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

    const waveController = new TickWaveController({
        session,
        settings,
        onRender: render,
    });

    screenController.onOpenDoorOption = (dx, dy) => {
        if (waveController.isBusy()) return;
        waveController.runAction(() =>
            session.prepareDoorAction("open_door", dx, dy),
        );
    };

    screenController.connectSession({
        session,
        waveController,
        onRender: render,
    });
    renderer.onResize = render;

    attachGameInput({
        keybindings: settings.keybindings,
        screenController,
        gameSession: session,
        waveController,
        translator,
        onRender: render,
    });

    window.addEventListener("error", (event) => {
        const message =
            event.error?.message ?? event.message ?? "Unknown runtime error";
        session.logError(message);
    });

    window.addEventListener("unhandledrejection", (event) => {
        const reason = event.reason;
        const message =
            reason instanceof Error
                ? reason.message
                : String(reason ?? "Unhandled promise rejection");
        session.logError(message);
    });

    render();

    session.log("log.dungeonGenerated", {}, { category: "system" });
}

initializeGame().catch((error) => {
    console.error(error);
    const status = document.getElementById("status");
    if (status) {
        status.textContent = `Game initialization failed: ${error.message}`;
    }
});
