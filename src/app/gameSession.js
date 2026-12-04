import { EventBus } from "../core/eventBus.js";
import { EntityManager } from "../ecs/entityManager.js";
import { PositionComponent } from "../components/positionComponent.js";
import { MovementComponent } from "../components/movementComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";
import { PlayerActionSystem } from "../systems/playerActionSystem.js";
import { EnemyFactory } from "../systems/enemyFactory.js";
import { createWorldSeed } from "../world/seededRandom.js";
import { DungeonLevelManager } from "../world/dungeonLevelManager.js";
import { createDungeonLevel } from "../world/dungeonLevelFactory.js";
import { createFloorContext } from "./floorContextFactory.js";

/** Default player sight radius in tiles. */
export const PLAYER_VISION_RANGE = 8;

/**
 * Owns live game state, floor management, and player/enemy turn actions.
 */
export class GameSession {
    /**
     * Initializes a new seeded run, generates floor 1, spawns the player in the
     * starting room, and registers player turn actions.
     */
    constructor({
        terrainRegistry,
        enemyArchetypeRegistry,
        settings,
        translator,
        onLog,
        onDoorCollision,
        onFloorChanged,
    }) {
        this.terrainRegistry = terrainRegistry;
        this.enemyArchetypeRegistry = enemyArchetypeRegistry;
        this.settings = settings;
        this.translator = translator;
        this.onLog = onLog;
        this.onDoorCollision = onDoorCollision;
        this.onFloorChanged = onFloorChanged;

        this.eventBus = new EventBus();
        this.worldSeed = createWorldSeed();
        this.entityManager = new EntityManager();
        this.enemyFactory = new EnemyFactory(
            this.entityManager,
            enemyArchetypeRegistry,
        );

        this.devState = {
            invulnerable: false,
            revealAll: false,
        };

        this.dungeonInfo = {
            nameKey: "ui.dungeonDefaultName",
            level: 1,
        };

        this.dungeonLevelManager = new DungeonLevelManager({
            worldSeed: this.worldSeed,
            createLevel: ({ depth, seeds }) =>
                createDungeonLevel({
                    depth,
                    seeds,
                    entityManager: this.entityManager,
                    enemyFactory: this.enemyFactory,
                    generation: {
                        width: 70,
                        height: 40,
                        maxRooms: 12,
                    },
                    enemyCounts: {
                        cave_rat: 8,
                        cave_bat: 5,
                    },
                }),
        });

        const firstLevel = this.dungeonLevelManager.activateLevel(1);
        const startingRoom = firstLevel.rooms[0];

        this.player = this.entityManager.createEntity("Player");
        this.player.addComponent(
            new PositionComponent(
                startingRoom.x + Math.floor(startingRoom.width / 2),
                startingRoom.y + Math.floor(startingRoom.height / 2),
            ),
        );
        this.player.addComponent(new MovementComponent({ modes: ["walk"] }));
        this.player.addComponent(new HealthComponent(20, 20));
        this.player.addComponent(
            new CombatStatsComponent({
                damageDice: { count: 1, sides: 4, bonus: 0 },
            }),
        );

        firstLevel.spatialIndex.addEntity(this.player);
        firstLevel.context = this.buildFloorContext(firstLevel);

        this.activeLevel = firstLevel;
        this.activeContext = firstLevel.context;

        this.playerActionSystem = new PlayerActionSystem({
            entityManager: this.entityManager,
        });
        this.registerPlayerActions();
    }

    /** Translates a localization key using the session's `Translator`. */
    t(key, params = {}) {
        return this.translator.t(key, params);
    }

    /** Translates `key` and forwards the resulting message to the `onLog` callback. */
    log(key, params = {}, options = {}) {
        this.onLog?.(this.t(key, params), options);
    }

    /** Creates the floor-scoped gameplay systems for `level`. */
    buildFloorContext(level) {
        return createFloorContext({
            level,
            entityManager: this.entityManager,
            terrainRegistry: this.terrainRegistry,
            enemyArchetypeRegistry: this.enemyArchetypeRegistry,
            player: this.player,
            isPlayerInvulnerable: () => this.devState.invulnerable,
            eventBus: this.eventBus,
            perceptionRange: PLAYER_VISION_RANGE,
        });
    }

    /** Registers `"open_door"`, `"close_door"`, and `"move"` handlers on `PlayerActionSystem`. */
    registerPlayerActions() {
        this.playerActionSystem.registerAction(
            "open_door",
            ({ entity, parameters }) => {
                const result = this.activeContext.doorSystem.openDoor(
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

        this.playerActionSystem.registerAction(
            "close_door",
            ({ entity, parameters }) => {
                const result = this.activeContext.doorSystem.closeDoor(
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

        this.playerActionSystem.registerAction("wait", () => ({
            success: true,
            actionCost: 100,
            executionDelay: 0,
        }));

        this.playerActionSystem.registerAction(
            "move",
            ({ entity, parameters }) => {
                const position = entity.getComponent(PositionComponent);
                const destinationX = position.x + parameters.dx;
                const destinationY = position.y + parameters.dy;

                const occupiedIds = this.activeContext.spatialIndex
                    .getEntitiesAt(destinationX, destinationY, position.z)
                    .filter((id) => id !== entity.id);

                const enemyId = occupiedIds.find((id) => {
                    const target = this.entityManager.getEntity(id);
                    return target?.hasComponent(EnemyComponent);
                });

                // Bump-to-attack: stepping onto an enemy triggers melee combat instead of movement.
                if (enemyId !== undefined) {
                    const result = this.activeContext.combatSystem.attack(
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

                const destinationTerrain =
                    this.activeContext.spatialIndex.world.getTerrain(
                        destinationX,
                        destinationY,
                        position.z,
                    );

                // Bump-to-interact: stepping into a closed door delegates to the collision popup.
                if (destinationTerrain === "door") {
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

                const result = this.activeContext.movementSystem.moveEntity(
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
            },
        );
    }

    /** Returns true while the player entity has positive health. */
    isPlayerAlive() {
        return this.player.getComponent(HealthComponent).isAlive;
    }

    /** Runs one AI turn for all enemies on the active floor and logs player defeat. */
    advanceEnemiesAndCheckDefeat() {
        this.activeContext.enemyAISystem.takeTurns(this.player.id);

        if (!this.isPlayerAlive()) {
            this.log("log.playerDefeated", {}, { category: "combat" });
        }
    }

    /**
     * Executes a player movement or bump-attack step by `(dx, dy)` and
     * advances enemy turns when the action succeeds.
     */
    movePlayer(dx, dy) {
        if (!this.isPlayerAlive()) return false;

        const result = this.playerActionSystem.execute(this.player.id, "move", {
            dx,
            dy,
        });

        if (!result.success) {
            if (result.reason === "closed_door") {
                this.onDoorCollision?.(dx, dy);
                return false;
            }

            if (
                result.reason === "impassable_terrain" ||
                result.reason === "occupied"
            ) {
                this.log("log.blocked", {}, { category: "movement" });
            }

            return false;
        }

        if (result.isAttack) {
            if (result.targetDestroyed) {
                this.log(
                    "log.combatDefeatEnemy",
                    { target: result.targetName },
                    { category: "combat" },
                );
            } else {
                this.log(
                    "log.combatHitEnemy",
                    { target: result.targetName, damage: result.damage },
                    { category: "combat" },
                );
            }
        } else {
            this.log("log.exploring", {}, { category: "movement" });
        }

        this.advanceEnemiesAndCheckDefeat();
        return true;
    }

    /**
     * Spends one turn waiting in place so enemy turns advance without moving.
     *
     * @returns {boolean} True when the turn was processed.
     */
    waitTurn() {
        if (!this.isPlayerAlive()) return false;

        const result = this.playerActionSystem.execute(this.player.id, "wait");
        if (!result.success) return false;

        this.log("log.wait", {}, { category: "movement" });
        this.advanceEnemiesAndCheckDefeat();
        return true;
    }

    /**
     * Computes which contextual interactions (adjacent doors, standing stairs)
     * are currently available around the player for touch/UI buttons.
     */
    getAvailableContextActions() {
        const playerPosition = this.player.getComponent(PositionComponent);
        const world = this.activeContext.spatialIndex.world;

        const openDoorDirections = [];
        const closeDoorDirections = [];

        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;

                const terrain = world.getTerrain(
                    playerPosition.x + dx,
                    playerPosition.y + dy,
                    playerPosition.z,
                );

                if (terrain === "door") {
                    openDoorDirections.push({ dx, dy });
                } else if (terrain === "open_door") {
                    closeDoorDirections.push({ dx, dy });
                }
            }
        }

        const downStairs = this.activeLevel.stairs.down;
        const upStairs = this.activeLevel.stairs.up;

        const canDescend =
            Boolean(downStairs) &&
            playerPosition.x === downStairs.x &&
            playerPosition.y === downStairs.y &&
            playerPosition.z === (downStairs.z ?? 0);

        const canAscend =
            Boolean(upStairs) &&
            playerPosition.x === upStairs.x &&
            playerPosition.y === upStairs.y &&
            playerPosition.z === (upStairs.z ?? 0);

        return {
            canOpenDoor: openDoorDirections.length > 0,
            canCloseDoor: closeDoorDirections.length > 0,
            openDoorDirections,
            closeDoorDirections,
            canDescend,
            canAscend,
        };
    }

    /**
     * Executes `"open_door"` or `"close_door"` in direction `(dx, dy)` and
     * advances enemy turns on success.
     */
    executeDoorAction(actionId, dx, dy) {
        if (!this.isPlayerAlive()) return false;

        const result = this.playerActionSystem.execute(
            this.player.id,
            actionId,
            { dx, dy },
        );

        if (!result.success) {
            const keyByReason = {
                no_closed_door: "log.doorNoClosed",
                no_open_door: "log.doorNoOpen",
                occupied: "log.doorOccupied",
                out_of_bounds: "log.doorOutOfBounds",
            };

            this.log(
                keyByReason[result.reason] ?? "log.doorCannot",
                {},
                { category: "door" },
            );
            return false;
        }

        this.log(
            actionId === "open_door" ? "log.doorOpened" : "log.doorClosed",
            {},
            { category: "door" },
        );

        this.advanceEnemiesAndCheckDefeat();
        return true;
    }

    /**
     * Spends one turn waiting in place so enemy turns advance without moving.
     *
     * @returns {boolean} True when the turn was processed.
     */
    waitTurn() {
        if (!this.isPlayerAlive()) return false;

        const result = this.playerActionSystem.execute(this.player.id, "wait");
        if (!result.success) return false;

        this.log("log.wait", {}, { category: "movement" });
        this.advanceEnemiesAndCheckDefeat();
        return true;
    }

    /**
     * Computes which contextual interactions (adjacent doors, standing stairs)
     * are currently available around the player for touch/UI buttons.
     */
    getAvailableContextActions() {
        const playerPosition = this.player.getComponent(PositionComponent);
        const world = this.activeContext.spatialIndex.world;

        const openDoorDirections = [];
        const closeDoorDirections = [];

        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;

                const terrain = world.getTerrain(
                    playerPosition.x + dx,
                    playerPosition.y + dy,
                    playerPosition.z,
                );

                if (terrain === "door") {
                    openDoorDirections.push({ dx, dy });
                } else if (terrain === "open_door") {
                    closeDoorDirections.push({ dx, dy });
                }
            }
        }

        const downStairs = this.activeLevel.stairs.down;
        const upStairs = this.activeLevel.stairs.up;

        const canDescend =
            Boolean(downStairs) &&
            playerPosition.x === downStairs.x &&
            playerPosition.y === downStairs.y &&
            playerPosition.z === (downStairs.z ?? 0);

        const canAscend =
            Boolean(upStairs) &&
            playerPosition.x === upStairs.x &&
            playerPosition.y === upStairs.y &&
            playerPosition.z === (upStairs.z ?? 0);

        return {
            canOpenDoor: openDoorDirections.length > 0,
            canCloseDoor: closeDoorDirections.length > 0,
            openDoorDirections,
            closeDoorDirections,
            canDescend,
            canAscend,
        };
    }

    /**
     * Moves the player up or down staircases between consecutive dungeon floors,
     * generating and initializing the destination floor if visited for the first time.
     */
    changeFloor(direction) {
        if (!this.isPlayerAlive()) return false;
        if (direction !== "up" && direction !== "down") return false;

        const playerPosition = this.player.getComponent(PositionComponent);
        const stairs = this.activeLevel.stairs[direction];

        if (!stairs) {
            this.log(
                direction === "down" ? "log.noStairsDown" : "log.noStairsUp",
                {},
                { category: "movement" },
            );
            return false;
        }

        const standingOnStairs =
            playerPosition.x === stairs.x &&
            playerPosition.y === stairs.y &&
            playerPosition.z === (stairs.z ?? 0);

        if (!standingOnStairs) {
            this.log(
                direction === "down"
                    ? "log.needStairsDown"
                    : "log.needStairsUp",
                {},
                { category: "movement" },
            );
            return false;
        }

        const destinationDepth =
            direction === "down"
                ? this.activeLevel.depth + 1
                : this.activeLevel.depth - 1;

        if (destinationDepth < 1) {
            this.log("log.cannotAscend", {}, { category: "movement" });
            return false;
        }

        const destinationLevel =
            this.dungeonLevelManager.getOrCreateLevel(destinationDepth);
        const destination = this.dungeonLevelManager.getStairDestination(
            this.activeLevel.depth,
            direction,
        );

        if (!destination || destination.depth !== destinationDepth) {
            this.log("log.stairsNowhere", {}, { category: "movement" });
            return false;
        }

        const arrivalPosition = destination.position;
        if (!arrivalPosition) {
            this.log("log.stairsInvalid", {}, { category: "movement" });
            return false;
        }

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
            this.log("log.stairsInconsistent", {}, { category: "system" });
            return false;
        }

        this.activeLevel.spatialIndex.removeEntity(this.player.id);

        playerPosition.x = arrivalPosition.x;
        playerPosition.y = arrivalPosition.y;
        playerPosition.z = arrivalPosition.z ?? 0;

        destinationLevel.spatialIndex.addEntity(this.player);

        this.activeLevel =
            this.dungeonLevelManager.activateLevel(destinationDepth);
        if (!this.activeLevel.context) {
            this.activeLevel.context = this.buildFloorContext(this.activeLevel);
        }

        this.activeContext = this.activeLevel.context;
        this.dungeonInfo.level = destinationDepth;

        this.onFloorChanged?.();

        this.log(
            direction === "down" ? "log.descend" : "log.ascend",
            { level: destinationDepth },
            { category: "movement" },
        );

        return true;
    }

    /** Moves the player onto a resolved stair coordinate and clears transient door UI. */
    teleportToStairTarget(direction, stairs) {
        this.activeContext.spatialIndex.moveEntity(
            this.player.id,
            stairs.x,
            stairs.y,
            stairs.z ?? 0,
        );

        this.onFloorChanged?.();

        this.log(
            "dev.teleportedStairs",
            {
                direction: this.t(
                    direction === "up"
                        ? "dev.directionUp"
                        : "dev.directionDown",
                ),
            },
            { category: "development" },
        );

        return true;
    }

    /** Dev helper: moves the player directly onto the ascending or descending stairs. */
    teleportToStairs(direction) {
        if (direction !== "up" && direction !== "down") return false;

        const stairs = this.activeLevel.stairs[direction];
        if (!stairs) {
            this.log(
                "dev.noDirectionStairs",
                {
                    direction: this.t(
                        direction === "up"
                            ? "dev.directionUp"
                            : "dev.directionDown",
                    ),
                },
                { category: "development" },
            );
            return false;
        }

        return this.teleportToStairTarget(direction, stairs);
    }

    /** Dev helper: moves the player directly onto the nearest staircase on the active floor. */
    teleportToNearestStairs() {
        const playerPosition = this.player.getComponent(PositionComponent);
        const candidates = [];

        for (const direction of ["up", "down"]) {
            const stairs = this.activeLevel.stairs[direction];
            if (!stairs) continue;

            const distance = Math.max(
                Math.abs(playerPosition.x - stairs.x),
                Math.abs(playerPosition.y - stairs.y),
            );

            candidates.push({ direction, stairs, distance });
        }

        if (candidates.length === 0) {
            this.log("dev.noStairs", {}, { category: "development" });
            return false;
        }

        candidates.sort((a, b) => a.distance - b.distance);
        const nearest = candidates[0];

        return this.teleportToStairTarget(nearest.direction, nearest.stairs);
    }

    /** Dev helper: toggles player damage immunity and returns the new state. */
    toggleInvulnerable() {
        this.devState.invulnerable = !this.devState.invulnerable;
        this.log(
            this.devState.invulnerable
                ? "dev.invulnerableOn"
                : "dev.invulnerableOff",
            {},
            { category: "development" },
        );
        return this.devState.invulnerable;
    }

    /** Dev helper: toggles full-map visibility and returns the new state. */
    toggleRevealAll() {
        this.devState.revealAll = !this.devState.revealAll;
        this.log(
            this.devState.revealAll ? "dev.revealOn" : "dev.revealOff",
            {},
            { category: "development" },
        );
        return this.devState.revealAll;
    }

    /**
     * Computes current line-of-sight, updates explored-tile memory, and returns
     * all state required to render the dungeon, minimap, and HUD.
     */
    getRenderSnapshot() {
        const playerPosition = this.player.getComponent(PositionComponent);
        const health = this.player.getComponent(HealthComponent);

        const visibleTiles = this.activeContext.perceptionSystem.getVisibleTiles(
            playerPosition,
            PLAYER_VISION_RANGE,
        );

        for (const key of visibleTiles) {
            this.activeLevel.exploredTiles.add(key);
        }

        const enemies = this.activeContext.spatialIndex
            .getEntitiesWith(PositionComponent, EnemyComponent)
            .map((entity) => {
                const position = entity.getComponent(PositionComponent);
                const enemyComponent = entity.getComponent(EnemyComponent);
                const definition = this.enemyArchetypeRegistry.get(
                    enemyComponent.getArchetypeId(),
                );

                return {
                    x: position.x,
                    y: position.y,
                    z: position.z,
                    glyph: definition.glyph,
                    color: definition.color,
                };
            });

        return {
            world: this.activeLevel.world,
            playerPosition,
            enemies,
            visibleTiles,
            exploredTiles: this.activeLevel.exploredTiles,
            revealAll: this.devState.revealAll,
            health,
            dungeonInfo: this.dungeonInfo,
        };
    }
}
