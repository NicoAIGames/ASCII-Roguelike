import { DUNGEON_GLYPHS } from "./src/world/dungeonGenerator.js";

import { createWorldSeed } from "./src/world/seededRandom.js";

import { DungeonLevelManager } from "./src/world/dungeonLevelManager.js";

import { createDungeonLevel } from "./src/world/dungeonLevelFactory.js";

import { DungeonRenderer } from "./src/ui/dungeonRenderer.js";
import { ActionLog } from "./src/ui/actionLog.js";
import { ActionLogPanel } from "./src/ui/actionLogPanel.js";
import { MinimapRenderer } from "./src/ui/minimapRenderer.js";
import { DoorDirectionSelector } from "./src/ui/doorDirectionSelector.js";

import { EntityManager } from "./src/ecs/entityManager.js";
import { PositionComponent } from "./src/components/positionComponent.js";
import { MovementComponent } from "./src/components/movementComponent.js";

import { TerrainRegistry } from "./src/world/terrainRegistry.js";

import { MovementSystem } from "./src/systems/movementSystem.js";
import { PlayerActionSystem } from "./src/systems/playerActionSystem.js";
import { CombatSystem } from "./src/systems/combatSystem.js";
import { EnemyAISystem } from "./src/systems/enemyAISystem.js";
import { DoorSystem } from "./src/systems/doorSystem.js";
import { PerceptionSystem } from "./src/systems/perceptionSystem.js";

import { EnemyArchetypeRegistry } from "./src/systems/enemyArchetypeRegistry.js";
import { EnemyFactory } from "./src/systems/enemyFactory.js";

import { EnemyComponent } from "./src/components/enemyComponent.js";
import { HealthComponent } from "./src/components/healthComponent.js";
import { CombatStatsComponent } from "./src/components/combatStatsComponent.js";

const canvas = document.getElementById("game-canvas");
const status = document.getElementById("status");
const actionLogElement = document.getElementById("recent-action-log");
const settingsButton = document.getElementById("settings-button");
const actionLogButton = document.getElementById("action-log-button");
const actionLogPanelElement = document.getElementById("action-log-panel");
const actionLogEntries = document.getElementById("action-log-entries");
const closeActionLogButton = document.getElementById("close-action-log");
const gameUI = document.getElementById("game-ui");
const minimapCanvas = document.getElementById("minimap");

const dungeonNameElement = document.getElementById("dungeon-name");
const dungeonLevelElement = document.getElementById("dungeon-level");
const healthBarElement = document.getElementById("health-bar");
const healthBarFill = document.getElementById("health-bar-fill");
const healthNumbersElement = document.getElementById("health-numbers");

const doorDirectionSelectorElement = document.getElementById(
    "door-direction-selector",
);

const doorCollisionPopup = document.getElementById("door-collision-popup");

const doorPopupOpenButton = document.getElementById("door-popup-open");

const doorPopupKickButton = document.getElementById("door-popup-kick");

let actionLog = null;

function logMessage(message, options = {}) {
    status.textContent = message;

    if (actionLog) {
        actionLog.add(message, options);
    }
}

async function loadTerrainRegistry() {
    const registry = new TerrainRegistry();

    const terrainIds = [
        "wall",
        "floor",
        "door",
        "open_door",
        "stairs_up",
        "stairs_down",
    ];

    for (const id of terrainIds) {
        const response = await fetch(`./src/data/terrains/${id}.json`);

        if (!response.ok) {
            throw new Error(`Failed to load terrain definition: ${id}`);
        }

        const definition = await response.json();
        registry.register(definition);
    }

    return registry;
}

async function loadEnemyArchetypes() {
    const response = await fetch("./src/data/enemies/basicEnemies.json");

    if (!response.ok) {
        throw new Error("Failed to load enemy archetypes.");
    }

    const definitions = await response.json();
    return new EnemyArchetypeRegistry(definitions);
}

async function initializeGame() {
    actionLog = new ActionLog(actionLogElement, { maxVisible: 5 });

    const dungeonInfo = {
        name: "Dungeon",
        level: 1,
    };

    const actionLogPanel = new ActionLogPanel({
        panel: actionLogPanelElement,
        entriesElement: actionLogEntries,
        actionLog,
    });

    const GAME_SCREENS = {
        GAMEPLAY: "gameplay",
        ACTION_LOG: "action_log",
        SETTINGS: "settings",
    };

    let currentScreen = GAME_SCREENS.GAMEPLAY;

    function setScreen(screen) {
        currentScreen = screen;

        const isGameplay = screen === GAME_SCREENS.GAMEPLAY;

        gameUI.classList.toggle("menu-open", !isGameplay);

        if (screen === GAME_SCREENS.ACTION_LOG) {
            actionLogPanel.open();
        } else {
            actionLogPanel.close();
        }
    }

    function returnToGameplay() {
        setScreen(GAME_SCREENS.GAMEPLAY);
    }

    settingsButton.addEventListener("click", () => {
        logMessage("Settings are not implemented yet.", {
            category: "system",
        });
    });

    actionLogButton.addEventListener("click", () => {
        if (currentScreen === GAME_SCREENS.GAMEPLAY) {
            setScreen(GAME_SCREENS.ACTION_LOG);
        }
    });

    closeActionLogButton.addEventListener("click", returnToGameplay);

    logMessage("Loading terrain definitions.", {
        category: "system",
    });

    const terrainRegistry = await loadTerrainRegistry();
    const enemyArchetypeRegistry = await loadEnemyArchetypes();

    // Every new game receives a new world seed.
    const worldSeed = createWorldSeed();

    const entityManager = new EntityManager();

    const enemyFactory = new EnemyFactory(
        entityManager,
        enemyArchetypeRegistry,
    );

    // Temporary development tools.
    let invulnerable = false;

    // All generated floors belong to this one manager.
    const dungeonLevelManager = new DungeonLevelManager({
        worldSeed,

        createLevel({ depth, seeds }) {
            return createDungeonLevel({
                depth,
                seeds,
                entityManager,
                enemyFactory,

                generation: {
                    width: 70,
                    height: 40,
                    maxRooms: 12,
                },

                enemyCounts: {
                    cave_rat: 8,
                    cave_bat: 5,
                },
            });
        },
    });

    // Generate and activate the first floor.
    const firstLevel = dungeonLevelManager.activateLevel(1);

    const renderer = new DungeonRenderer(canvas, DUNGEON_GLYPHS);

    const minimapRenderer = new MinimapRenderer(minimapCanvas);

    // The player is one persistent entity shared by every floor.
    const startingRoom = firstLevel.rooms[0];

    const player = entityManager.createEntity("Player");

    player.addComponent(
        new PositionComponent(
            startingRoom.x + Math.floor(startingRoom.width / 2),
            startingRoom.y + Math.floor(startingRoom.height / 2),
        ),
    );

    player.addComponent(
        new MovementComponent({
            modes: ["walk"],
        }),
    );

    player.addComponent(new HealthComponent(20, 20));

    player.addComponent(
        new CombatStatsComponent({
            damageDice: {
                count: 1,
                sides: 4,
                bonus: 0,
            },
        }),
    );

    // Create systems for a floor only once.
    // The resulting context is retained by that floor.
    function createFloorContext(level) {
        const spatialIndex = level.spatialIndex;

        // Enemy AI should only see entities belonging to this floor.
        // The global EntityManager still owns every entity.
        const floorEntityManager = {
            getEntity(entityId) {
                return entityManager.getEntity(entityId);
            },

            getEntitiesWith(...components) {
                return entityManager
                    .getEntitiesWith(...components)
                    .filter(
                        (entity) => spatialIndex.getPosition(entity.id) != null,
                    );
            },

            getAllEntities() {
                return entityManager
                    .getAllEntities()
                    .filter(
                        (entity) => spatialIndex.getPosition(entity.id) != null,
                    );
            },
        };

        const movementSystem = new MovementSystem({
            entityManager,
            spatialIndex,
            terrainRegistry,
        });

        const combatSystem = new CombatSystem({
            entityManager,
            spatialIndex,
        });

        // Development invulnerability.
        // Enemies can still attack, but cannot damage the player.
        const originalAttack = combatSystem.attack.bind(combatSystem);

        combatSystem.attack = (attackerId, targetId) => {
            if (invulnerable && targetId === player.id) {
                const health = player.getComponent(HealthComponent);

                return {
                    success: true,
                    attackerId,
                    targetId,
                    rolls: [],
                    damageBonus: 0,
                    damage: 0,
                    remainingHealth: health.current,
                    targetDefeated: false,
                    targetDestroyed: false,
                    invulnerable: true,
                };
            }

            return originalAttack(attackerId, targetId);
        };

        const doorSystem = new DoorSystem({
            entityManager,
            spatialIndex,
        });

        const perceptionSystem = new PerceptionSystem({
            spatialIndex,
            terrainRegistry,
        });

        const enemyAISystem = new EnemyAISystem({
            entityManager: floorEntityManager,
            spatialIndex,
            movementSystem,
            combatSystem,
            doorSystem,
            perceptionSystem,
            terrainRegistry,
            archetypeRegistry: enemyArchetypeRegistry,
            perceptionRange: 8,
        });

        return {
            spatialIndex,
            movementSystem,
            combatSystem,
            doorSystem,
            perceptionSystem,
            enemyAISystem,
        };
    }

    // Add the player to the first floor.
    firstLevel.spatialIndex.addEntity(player);

    firstLevel.context = createFloorContext(firstLevel);

    let activeLevel = firstLevel;
    let activeContext = firstLevel.context;

    function updateHUD() {
        const health = player.getComponent(HealthComponent);

        const percentage = Math.max(
            0,
            Math.min(100, (health.current / health.maximum) * 100),
        );

        dungeonNameElement.textContent = dungeonInfo.name;
        dungeonLevelElement.textContent = `Level ${dungeonInfo.level}`;

        healthBarFill.style.width = `${percentage}%`;

        healthNumbersElement.textContent = `${health.current} / ${health.maximum}`;

        healthBarElement.setAttribute("aria-valuemax", health.maximum);
        healthBarElement.setAttribute("aria-valuenow", health.current);
    }

    const playerActionSystem = new PlayerActionSystem({
        entityManager,
    });

    // Player vision and explored-map memory belong to each floor.
    const PLAYER_VISION_RANGE = 8;
    let revealAll = false;

    // Register door-opening action.
    playerActionSystem.registerAction("open_door", ({ entity, parameters }) => {
        const result = activeContext.doorSystem.openDoor(
            entity.id,
            parameters.dx,
            parameters.dy,
        );

        return {
            ...result,
            actionCost: result.success ? 100 : 0,
            executionDelay: 0,
        };
    });

    // Register door-closing action.
    playerActionSystem.registerAction(
        "close_door",
        ({ entity, parameters }) => {
            const result = activeContext.doorSystem.closeDoor(
                entity.id,
                parameters.dx,
                parameters.dy,
            );

            return {
                ...result,
                actionCost: result.success ? 100 : 0,
                executionDelay: 0,
            };
        },
    );

    // Register movement as a player action.
    playerActionSystem.registerAction("move", ({ entity, parameters }) => {
        const position = entity.getComponent(PositionComponent);

        const destinationX = position.x + parameters.dx;
        const destinationY = position.y + parameters.dy;

        const occupiedIds = activeContext.spatialIndex
            .getEntitiesAt(destinationX, destinationY, position.z)
            .filter((id) => id !== entity.id);

        // Moving into an enemy automatically initiates an attack.
        const enemyId = occupiedIds.find((id) => {
            const target = entityManager.getEntity(id);
            return target?.hasComponent(EnemyComponent);
        });

        if (enemyId !== undefined) {
            const result = activeContext.combatSystem.attack(
                entity.id,
                enemyId,
            );

            return {
                ...result,
                isAttack: true,
                actionCost: result.success ? 100 : 0,
                executionDelay: 0,
            };
        }

        const destinationTile = activeContext.spatialIndex.world.getTile(
            destinationX,
            destinationY,
            position.z,
        );

        if (destinationTile?.terrainId === "door") {
            return {
                success: false,
                reason: "closed_door",
                actionCost: 0,
                executionDelay: 0,
            };
        }

        if (occupiedIds.length > 0) {
            return {
                success: false,
                reason: "occupied",
                actionCost: 0,
                executionDelay: 0,
            };
        }

        const result = activeContext.movementSystem.moveEntity(
            entity.id,
            parameters.dx,
            parameters.dy,
        );

        return {
            ...result,
            isAttack: false,
            actionCost: result.success ? 100 : 0,
            executionDelay: 0,
        };
    });

    // Render the currently active floor.
    function render() {
        const playerPosition = player.getComponent(PositionComponent);

        updateHUD();

        const visibleTiles = activeContext.perceptionSystem.getVisibleTiles(
            playerPosition,
            PLAYER_VISION_RANGE,
        );

        for (const key of visibleTiles) {
            activeLevel.exploredTiles.add(key);
        }

        // Only render enemies indexed on the active floor.
        const enemies = entityManager
            .getEntitiesWith(PositionComponent, EnemyComponent)
            .filter(
                (entity) =>
                    activeContext.spatialIndex.getPosition(entity.id) !== null,
            )
            .map((entity) => {
                const position = entity.getComponent(PositionComponent);
                const enemyComponent = entity.getComponent(EnemyComponent);

                const definition = enemyArchetypeRegistry.get(
                    enemyComponent.getArchetypeId(),
                );

                return {
                    x: position.x,
                    y: position.y,
                    z: position.z,
                    glyph: definition.glyph,
                };
            });

        renderer.render(activeLevel.world, playerPosition, enemies, {
            visibleTiles,
            exploredTiles: activeLevel.exploredTiles,
            revealAll,
        });

        if (doorDirectionSelector.active) {
            const screenPosition = renderer.getTileScreenPosition(
                playerPosition.x,
                playerPosition.y,
            );

            doorDirectionSelector.updatePosition(
                screenPosition.x,
                screenPosition.y,
                window.innerWidth,
                window.innerHeight,
            );
        }

        minimapRenderer.render(
            activeLevel.world,
            playerPosition,
            visibleTiles,
            activeLevel.exploredTiles,
            renderer.getViewportBounds(),
        );
    }

    renderer.onResize = render;

    // Door collision popup state.
    let pendingCollisionDoor = null;

    function openDoorCollisionPopup(dx, dy) {
        pendingCollisionDoor = { dx, dy };
        doorCollisionPopup.hidden = false;
        doorPopupOpenButton.focus();
    }

    function closeDoorCollisionPopup() {
        pendingCollisionDoor = null;
        doorCollisionPopup.hidden = true;
    }

    function chooseDoorPopupOption(option) {
        if (!pendingCollisionDoor) {
            return;
        }

        const { dx, dy } = pendingCollisionDoor;

        closeDoorCollisionPopup();

        if (option === "open") {
            performDoorActionWithId("open_door", dx, dy);
            return;
        }

        if (option === "kick") {
            logMessage("Kicking doors is not implemented yet.", {
                category: "door",
            });
        }
    }

    doorPopupOpenButton.addEventListener("click", () => {
        chooseDoorPopupOption("open");
    });

    doorPopupKickButton.addEventListener("click", () => {
        chooseDoorPopupOption("kick");
    });

    // Player movement.
    function movePlayer(dx, dy) {
        if (!player.getComponent(HealthComponent).isAlive) {
            return;
        }

        const result = playerActionSystem.execute(player.id, "move", {
            dx,
            dy,
        });

        if (!result.success) {
            if (result.reason === "closed_door") {
                openDoorCollisionPopup(dx, dy);
                return;
            }

            if (
                result.reason === "impassable_terrain" ||
                result.reason === "occupied"
            ) {
                logMessage("Something blocks your way.", {
                    category: "movement",
                });
            }

            return;
        }

        if (result.isAttack) {
            if (result.targetDestroyed) {
                logMessage(`You defeated the ${result.targetName}!`, {
                    category: "combat",
                });
            } else {
                logMessage(
                    `You hit the ${result.targetName} for ${result.damage} damage!`,
                    { category: "combat" },
                );
            }
        } else {
            logMessage("Exploring!", {
                category: "movement",
            });
        }

        activeContext.enemyAISystem.takeTurns(player.id);

        const playerHealth = player.getComponent(HealthComponent);

        if (!playerHealth.isAlive) {
            logMessage("You have been defeated!", {
                category: "combat",
            });

            render();
            return;
        }

        render();
    }

    // Change dungeon floor using the stairs under the player.

    function changeFloor(direction) {
        if (!player.getComponent(HealthComponent).isAlive) {
            return;
        }

        if (direction !== "up" && direction !== "down") {
            return;
        }

        const playerPosition = player.getComponent(PositionComponent);
        const stairs = activeLevel.stairs[direction];

        if (!stairs) {
            logMessage(
                direction === "down"
                    ? "There are no stairs leading down here."
                    : "There are no stairs leading up here.",
                { category: "movement" },
            );

            return;
        }

        const standingOnStairs =
            playerPosition.x === stairs.x &&
            playerPosition.y === stairs.y &&
            playerPosition.z === (stairs.z ?? 0);

        if (!standingOnStairs) {
            logMessage(
                direction === "down"
                    ? "You need to stand on descending stairs to go down."
                    : "You need to stand on ascending stairs to go up.",
                { category: "movement" },
            );

            return;
        }

        const destinationDepth =
            direction === "down"
                ? activeLevel.depth + 1
                : activeLevel.depth - 1;

        if (destinationDepth < 1) {
            logMessage("You cannot ascend any farther.", {
                category: "movement",
            });

            return;
        }

        // Generate the destination floor if it does not exist yet.
        // This also establishes its reciprocal stair connection.
        const destinationLevel =
            dungeonLevelManager.getOrCreateLevel(destinationDepth);

        // Retrieve the actual linked destination, not an independently
        // selected staircase from the destination floor.
        const destination = dungeonLevelManager.getStairDestination(
            activeLevel.depth,
            direction,
        );

        if (!destination || destination.depth !== destinationDepth) {
            logMessage("The staircase does not lead anywhere.", {
                category: "movement",
            });

            return;
        }

        const arrivalPosition = destination.position;

        if (!arrivalPosition) {
            logMessage("The staircase has no valid destination.", {
                category: "movement",
            });

            return;
        }

        // Confirm the linked position matches the destination floor's
        // corresponding staircase.
        const expectedArrivalStairs =
            direction === "down"
                ? destinationLevel.stairs.up
                : destinationLevel.stairs.down;

        if (
            !expectedArrivalStairs ||
            arrivalPosition.x !== expectedArrivalStairs.x ||
            arrivalPosition.y !== expectedArrivalStairs.y ||
            (arrivalPosition.z ?? 0) !== (expectedArrivalStairs.z ?? 0)
        ) {
            logMessage("The staircase connection is inconsistent.", {
                category: "system",
            });

            return;
        }

        // Remove the player from the old floor.
        activeLevel.spatialIndex.removeEntity(player.id);

        // Place the player on the linked staircase.
        playerPosition.x = arrivalPosition.x;
        playerPosition.y = arrivalPosition.y;
        playerPosition.z = arrivalPosition.z ?? 0;

        // Add the same player entity to the destination floor.
        destinationLevel.spatialIndex.addEntity(player);

        // Activate the destination floor.
        activeLevel = dungeonLevelManager.activateLevel(destinationDepth);

        // Reuse its systems if this floor has already been visited.
        if (!activeLevel.context) {
            activeLevel.context = createFloorContext(activeLevel);
        }

        activeContext = activeLevel.context;
        dungeonInfo.level = destinationDepth;

        closeDoorCollisionPopup();
        pendingDoorAction = null;
        doorDirectionSelector.close();

        logMessage(
            direction === "down"
                ? `You descend to dungeon level ${destinationDepth}.`
                : `You ascend to dungeon level ${destinationDepth}.`,
            { category: "movement" },
        );

        render();
    }

    // Development tool: teleport to the nearest stairs.
    function teleportToNearestStairs() {
        const playerPosition = player.getComponent(PositionComponent);

        const candidates = [];

        for (const direction of ["up", "down"]) {
            const stairs = activeLevel.stairs[direction];

            if (!stairs) {
                continue;
            }

            const distance = Math.max(
                Math.abs(playerPosition.x - stairs.x),
                Math.abs(playerPosition.y - stairs.y),
            );

            candidates.push({
                direction,
                stairs,
                distance,
            });
        }

        if (candidates.length === 0) {
            logMessage("No stairs exist on this floor.", {
                category: "development",
            });

            return;
        }

        candidates.sort((a, b) => a.distance - b.distance);

        const nearest = candidates[0];

        activeContext.spatialIndex.moveEntity(
            player.id,
            nearest.stairs.x,
            nearest.stairs.y,
            nearest.stairs.z ?? 0,
        );

        closeDoorCollisionPopup();
        pendingDoorAction = null;
        doorDirectionSelector.close();

        logMessage(
            `Teleported to the ${nearest.direction === "up" ? "ascending" : "descending"} stairs.`,
            { category: "development" },
        );

        render();
    }

    // Temporary development movement controls.
    const movementKeys = {
        w: [0, -1],
        ArrowUp: [0, -1],

        s: [0, 1],
        ArrowDown: [0, 1],

        a: [-1, 0],
        ArrowLeft: [-1, 0],

        d: [1, 0],
        ArrowRight: [1, 0],
    };

    let pendingDoorAction = null;

    const doorDirectionSelector = new DoorDirectionSelector(
        doorDirectionSelectorElement,
        {
            onSelect: (dx, dy) => {
                performDoorAction(dx, dy);
            },

            onCancel: () => {
                pendingDoorAction = null;

                logMessage("Door interaction cancelled.", {
                    category: "door",
                });
            },
        },
    );

    const doorDirectionKeys = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],

        8: [0, -1],
        2: [0, 1],
        4: [-1, 0],
        6: [1, 0],

        7: [-1, -1],
        9: [1, -1],
        1: [-1, 1],
        3: [1, 1],

        Numpad8: [0, -1],
        Numpad2: [0, 1],
        Numpad4: [-1, 0],
        Numpad6: [1, 0],

        Numpad7: [-1, -1],
        Numpad9: [1, -1],
        Numpad1: [-1, 1],
        Numpad3: [1, 1],

        Home: [-1, -1],
        PageUp: [1, -1],
        End: [-1, 1],
        PageDown: [1, 1],
    };

    function executeDoorAction(actionId, dx, dy) {
        if (!player.getComponent(HealthComponent).isAlive) {
            return;
        }

        const result = playerActionSystem.execute(player.id, actionId, {
            dx,
            dy,
        });

        if (!result.success) {
            const messages = {
                no_closed_door: "There is no closed door in that direction.",
                no_open_door: "There is no open door in that direction.",
                occupied: "Something is blocking the doorway.",
                out_of_bounds: "There is nothing there.",
            };

            logMessage(messages[result.reason] ?? "You cannot do that.", {
                category: "door",
            });

            return;
        }

        logMessage(
            actionId === "open_door"
                ? "You open the door."
                : "You close the door.",
            { category: "door" },
        );

        activeContext.enemyAISystem.takeTurns(player.id);

        if (!player.getComponent(HealthComponent).isAlive) {
            logMessage("You have been defeated!", {
                category: "combat",
            });
        }

        render();
    }

    function performDoorAction(dx, dy) {
        const actionId = pendingDoorAction;

        pendingDoorAction = null;
        doorDirectionSelector.close();

        if (!actionId) {
            return;
        }

        executeDoorAction(actionId, dx, dy);
    }

    function performDoorActionWithId(actionId, dx, dy) {
        pendingDoorAction = null;
        doorDirectionSelector.close();

        executeDoorAction(actionId, dx, dy);
    }

    // Keyboard input.
    window.addEventListener("keydown", (event) => {
        if (currentScreen !== GAME_SCREENS.GAMEPLAY) {
            if (event.key === "Escape") {
                event.preventDefault();
                returnToGameplay();
            }

            return;
        }

        if (!doorCollisionPopup.hidden) {
            if (event.key === "Escape") {
                event.preventDefault();
                closeDoorCollisionPopup();
                return;
            }

            if (event.key === "o") {
                event.preventDefault();
                chooseDoorPopupOption("open");
                return;
            }

            if (event.key === "k") {
                event.preventDefault();
                chooseDoorPopupOption("kick");
                return;
            }

            event.preventDefault();
            return;
        }

        // F4: Toggle development invulnerability.
        if (event.key === "F4") {
            event.preventDefault();

            invulnerable = !invulnerable;

            logMessage(
                invulnerable
                    ? "Development invulnerability enabled."
                    : "Development invulnerability disabled.",
                { category: "development" },
            );

            return;
        }

        // F6: Teleport to the nearest stairs.
        if (event.key === "F6") {
            event.preventDefault();
            teleportToNearestStairs();
            return;
        }

        if (event.key === "F1") {
            event.preventDefault();

            logMessage("Settings are not implemented yet.", {
                category: "system",
            });

            return;
        }

        if (event.key === "L") {
            event.preventDefault();
            setScreen(GAME_SCREENS.ACTION_LOG);
            return;
        }

        if (event.key === "F3") {
            event.preventDefault();

            revealAll = !revealAll;

            logMessage(
                revealAll
                    ? "Development map reveal enabled."
                    : "Development map reveal disabled.",
                { category: "development" },
            );

            render();
            return;
        }

        if (event.key === "Escape" && pendingDoorAction) {
            event.preventDefault();
            doorDirectionSelector.cancel();
            return;
        }

        if (pendingDoorAction) {
            const direction = doorDirectionKeys[event.key];

            if (direction) {
                event.preventDefault();
                performDoorAction(...direction);
            }

            return;
        }

        // Descend and ascend using traditional roguelike commands.
        if (event.key === ">") {
            event.preventDefault();
            changeFloor("down");
            return;
        }

        if (event.key === "<") {
            event.preventDefault();
            changeFloor("up");
            return;
        }

        if (event.key === "o") {
            event.preventDefault();
            pendingDoorAction = "open_door";
            doorDirectionSelector.open("open_door");
            render();
            return;
        }

        if (event.key === "c") {
            event.preventDefault();
            pendingDoorAction = "close_door";
            doorDirectionSelector.open("close_door");
            render();
            return;
        }

        const movement = movementKeys[event.key];

        if (!movement) {
            return;
        }

        event.preventDefault();
        movePlayer(...movement);
    });

    render();

    logMessage("Dungeon generated. Explore! Use > and < on stairs.", {
        category: "system",
    });
}

initializeGame().catch((error) => {
    console.error(error);

    logMessage(`Game initialization failed: ${error.message}`, {
        category: "system",
    });
});
