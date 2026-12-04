import { DUNGEON_GLYPHS } from "./src/world/dungeonGenerator.js";
import { DungeonRenderer } from "./src/ui/dungeonRenderer.js";
import { MinimapRenderer } from "./src/ui/minimapRenderer.js";
import { GameSettings } from "./src/config/gameSettings.js";
import { Translator } from "./src/i18n/translator.js";
import { loadTerrainRegistry, loadEnemyArchetypes } from "./src/app/dataLoader.js";
import { GameSession } from "./src/app/gameSession.js";
import { ScreenController } from "./src/app/screenController.js";
import { attachGameInput } from "./src/app/inputController.js";

/** Collects all DOM elements required by the renderers and `ScreenController`. */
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
    };
}

/** Bootstraps configuration, localization, data registries, renderers, session, and input. */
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

    screenController.onOpenDoorOption = (dx, dy) => {
        session.executeDoorAction("open_door", dx, dy);
        render();
    };

    /** Pulls a fresh render snapshot and redraws HUD, main canvas, overlays, and minimap. */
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

        minimapRenderer.render(
            snapshot.world,
            snapshot.playerPosition,
            snapshot.visibleTiles,
            snapshot.exploredTiles,
            renderer.getViewportBounds(),
        );
    }

    renderer.onResize = render;

    attachGameInput({
        keybindings: settings.keybindings,
        screenController,
        gameSession: session,
        translator,
        onRender: render,
    });

    render();

    screenController.logMessage(translator.t("log.dungeonGenerated"), {
        category: "system",
    });
}

initializeGame().catch((error) => {
    console.error(error);
    const status = document.getElementById("status");
    if (status) {
        status.textContent = `Game initialization failed: ${error.message}`;
    }
});
