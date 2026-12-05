import { PositionComponent } from "../components/positionComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";
import { HealthComponent } from "../components/healthComponent.js";

// Cardinal directions first so BFS prefers orthogonal steps before diagonals.
const DIRECTIONS = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 1, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: -1, y: -1 },
];

/**
 * Drives turn-based AI for aggressive enemies: tracking line-of-sight and last
 * known player coordinates, opening closed doors along paths, pursuing via BFS,
 * and executing adjacent melee attacks.
 */
export class EnemyAISystem {
    /**
     * @param {object} options - Required gameplay systems, registries, and AI tuning limits.
     */
    constructor({
        entityManager,
        spatialIndex,
        movementSystem,
        combatSystem,
        doorSystem,
        perceptionSystem,
        terrainRegistry,
        archetypeRegistry,
        lootAccess = null,
        perceptionRange = 8,
        maxSearchDistance = 32,
    }) {
        if (
            !entityManager ||
            !spatialIndex ||
            !movementSystem ||
            !combatSystem ||
            !doorSystem ||
            !perceptionSystem ||
            !terrainRegistry ||
            !archetypeRegistry
        ) {
            throw new TypeError(
                "EnemyAISystem requires all gameplay systems and registries.",
            );
        }

        if (!Number.isInteger(perceptionRange) || perceptionRange < 1) {
            throw new RangeError(
                "Perception range must be a positive integer.",
            );
        }

        this.entityManager = entityManager;
        this.spatialIndex = spatialIndex;
        this.movementSystem = movementSystem;
        this.combatSystem = combatSystem;
        this.doorSystem = doorSystem;
        this.perceptionSystem = perceptionSystem;
        this.terrainRegistry = terrainRegistry;
        this.archetypeRegistry = archetypeRegistry;
        this.lootAccess = lootAccess;
        this.perceptionRange = perceptionRange;
        this.maxSearchDistance = maxSearchDistance;

        // Stores the last position at which each enemy saw the player.
        this.lastKnownPlayerPositions = new Map();
    }

    /**
     * Runs a single aggressive enemy's turn against `playerId`.
     * Returns `null` if the enemy cannot act or has no target yet.
     *
     * @param {object} enemy - Enemy entity taking its turn.
     * @param {number} playerId - Entity ID of the player.
     * @returns {object|null} Action descriptor with `actionCost` and `executionDelay`.
     */
    takeTurn(enemy, playerId) {
        const player = this.entityManager.getEntity(playerId);

        if (!player || !player.active) return null;

        const playerPosition = player.getComponent(PositionComponent);
        const playerHealth = player.getComponent(HealthComponent);

        if (!playerPosition || !playerHealth || !playerHealth.isAlive) {
            return null;
        }

        if (!enemy || !enemy.active) return null;

        const enemyPosition = enemy.getComponent(PositionComponent);
        const enemyComponent = enemy.getComponent(EnemyComponent);

        if (!enemyPosition || !enemyComponent) return null;

        const definition = this.archetypeRegistry.get(
            enemyComponent.getArchetypeId(),
        );

        if (!definition || definition.behaviorId !== "aggressive") {
            return null;
        }

        if (enemyPosition.z !== playerPosition.z) return null;

        let lootEvents = [];
        if (enemyComponent.isHumanoid && this.lootAccess) {
            lootEvents =
                this.lootAccess.pickupItemsOnTile(enemy, enemyPosition) ?? [];
        }

        const canCurrentlySeePlayer = this.perceptionSystem.canSee(
            enemyPosition,
            playerPosition,
            this.perceptionRange,
        );

        if (canCurrentlySeePlayer) {
            this.lastKnownPlayerPositions.set(enemy.id, {
                x: playerPosition.x,
                y: playerPosition.y,
                z: playerPosition.z,
            });
        }

        const rememberedPosition = this.lastKnownPlayerPositions.get(enemy.id);

        const distanceToPlayer = Math.max(
            Math.abs(playerPosition.x - enemyPosition.x),
            Math.abs(playerPosition.y - enemyPosition.y),
        );

        // Only attack the actual player when currently visible and adjacent.
        if (canCurrentlySeePlayer && distanceToPlayer === 1) {
            return {
                enemyId: enemy.id,
                enemyName: definition.name,
                lootEvents,
                ...this.combatSystem.attack(enemy.id, player.id),
                action: "attack",
                actionCost: 100,
                executionDelay: 0,
            };
        }

        // Humanoids check for visible dropped gear upgrades on the ground before chasing blindly.
        let lootTarget = null;
        if (enemyComponent.isHumanoid && this.lootAccess) {
            lootTarget = this.lootAccess.findVisibleUpgradeLoot(
                enemy,
                enemyPosition,
                this.perceptionSystem,
                this.perceptionRange,
            );
        }

        // An enemy that has never seen the player AND spots no loot has no target.
        if (!canCurrentlySeePlayer && !rememberedPosition && !lootTarget) {
            if (lootEvents.length > 0) {
                return {
                    enemyId: enemy.id,
                    enemyName: definition.name,
                    lootEvents,
                    action: "loot",
                    actionCost: 100,
                    executionDelay: 0,
                };
            }
            return null;
        }

        const targetPosition =
            lootTarget ??
            (canCurrentlySeePlayer ? playerPosition : rememberedPosition);

        const distance = Math.max(
            Math.abs(targetPosition.x - enemyPosition.x),
            Math.abs(targetPosition.y - enemyPosition.y),
        );

        // The enemy reached the last known position but did not
        // find the player. It has lost the trail.
        if (!lootTarget && !canCurrentlySeePlayer && distance === 0) {
            this.lastKnownPlayerPositions.delete(enemy.id);

            return {
                enemyId: enemy.id,
                enemyName: definition.name,
                lootEvents,
                action: "idle",
                reason: "lost_target",
                actionCost: 100,
                executionDelay: 0,
            };
        }

        const nextStep = this.findNextStep(
            enemyPosition,
            targetPosition,
            player.id,
        );

        if (!nextStep) {
            return {
                enemyId: enemy.id,
                enemyName: definition.name,
                lootEvents,
                action: "idle",
                reason: "no_path",
                actionCost: 100,
                executionDelay: 0,
            };
        }

        const dx = nextStep.x - enemyPosition.x;
        const dy = nextStep.y - enemyPosition.y;

        const nextTerrain =
            typeof this.spatialIndex.world.getTerrain === "function"
                ? this.spatialIndex.world.getTerrain(
                      nextStep.x,
                      nextStep.y,
                      enemyPosition.z,
                  )
                : this.spatialIndex.world.getTile(
                      nextStep.x,
                      nextStep.y,
                      enemyPosition.z,
                  )?.terrainId;

        if (nextTerrain === this.doorSystem.closedDoorTerrain) {
            const doorResult = this.doorSystem.openDoor(enemy.id, dx, dy);

            return {
                enemyId: enemy.id,
                enemyName: definition.name,
                lootEvents,
                action: "open_door",
                actionCost: 100,
                executionDelay: 0,
                ...doorResult,
            };
        }

        const movementResult = this.movementSystem.moveEntity(
            enemy.id,
            dx,
            dy,
        );

        // Immediately scoop up ground items when stepping onto a loot tile.
        if (movementResult.success && enemyComponent.isHumanoid && this.lootAccess) {
            const arrivedPos = enemy.getComponent(PositionComponent);
            const arrivedLoot =
                this.lootAccess.pickupItemsOnTile(enemy, arrivedPos) ?? [];
            lootEvents = [...lootEvents, ...arrivedLoot];
        }

        return {
            enemyId: enemy.id,
            enemyName: definition.name,
            lootEvents,
            action: "move",
            actionCost: 100,
            executionDelay: 0,
            ...movementResult,
        };
    }

    /**
     * Processes one turn for every active aggressive enemy on the player's
     * depth, sorted deterministically by ascending entity ID.
     *
     * @param {number} playerId - Entity ID of the player.
     * @returns {Array<object>} Action logs produced by enemies that acted.
     */
    takeTurns(playerId) {
        const player = this.entityManager.getEntity(playerId);

        if (!player || !player.active) return [];

        const playerHealth = player.getComponent(HealthComponent);
        if (!playerHealth || !playerHealth.isAlive) {
            return [];
        }

        const enemies = this.entityManager
            .getEntitiesWith(PositionComponent, EnemyComponent)
            .sort((a, b) => a.id - b.id);

        const results = [];

        for (const enemy of enemies) {
            if (!playerHealth.isAlive) break;

            const result = this.takeTurn(enemy, playerId);
            if (result) {
                results.push(result);
            }
        }

        return results;
    }

    /**
     * Runs a bounded breadth-first search from `start` toward `target` and
     * returns the first `{x, y}` step along the shortest valid path, or null.
     *
     * @param {{x: number, y: number, z: number}} start - Enemy's current position.
     * @param {{x: number, y: number}} target - Goal coordinates.
     * @param {number} playerId - Player entity ID (allowed to occupy the target tile).
     * @returns {{x: number, y: number}|null}
     */
    findNextStep(start, target, playerId) {
        const key = (x, y) => `${x},${y}`;

        const targetKey = key(target.x, target.y);

        const queue = [
            {
                x: start.x,
                y: start.y,
                distance: 0,
                firstStep: null,
            },
        ];

        const visited = new Set([key(start.x, start.y)]);

        for (let index = 0; index < queue.length; index++) {
            const current = queue[index];

            if (key(current.x, current.y) === targetKey) {
                return current.firstStep;
            }

            if (current.distance >= this.maxSearchDistance) {
                continue;
            }

            for (const direction of DIRECTIONS) {
                const x = current.x + direction.x;
                const y = current.y + direction.y;
                const nextKey = key(x, y);

                if (visited.has(nextKey)) continue;

                if (!this.canEnter(x, y, start.z, playerId, true)) {
                    continue;
                }

                const diagonal = direction.x !== 0 && direction.y !== 0;

                // Disallow diagonal corner-cutting unless both adjacent cardinal tiles
                // are freely traversable without needing to open a closed door.
                if (diagonal) {
                    const horizontalClear = this.canEnter(
                        current.x + direction.x,
                        current.y,
                        start.z,
                        playerId,
                        false,
                    );

                    const verticalClear = this.canEnter(
                        current.x,
                        current.y + direction.y,
                        start.z,
                        playerId,
                        false,
                    );

                    if (!horizontalClear || !verticalClear) {
                        continue;
                    }
                }

                visited.add(nextKey);

                queue.push({
                    x,
                    y,
                    distance: current.distance + 1,
                    firstStep: current.firstStep ?? { x, y },
                });
            }
        }

        return null;
    }

    /**
     * Checks whether `(x, y, z)` can be entered during pathfinding (optionally
     * permitting closed doors and allowing the player's own tile as a goal).
     *
     * @param {number} x - Tile x-coordinate.
     * @param {number} y - Tile y-coordinate.
     * @param {number} z - Dungeon level.
     * @param {number} playerId - Player entity ID.
     * @param {boolean} [allowClosedDoor=false] - Whether closed doors count as traversable.
     * @returns {boolean}
     */
    canEnter(x, y, z, playerId, allowClosedDoor = false) {
        const world = this.spatialIndex.world;

        if (!world.isInBounds(x, y, z)) return false;

        const terrainId =
            typeof world.getTerrain === "function"
                ? world.getTerrain(x, y, z)
                : world.getTile(x, y, z)?.terrainId;

        const isClosedDoor = terrainId === this.doorSystem.closedDoorTerrain;

        if (isClosedDoor && !allowClosedDoor) return false;

        const terrain = this.terrainRegistry.get(terrainId);

        if (!terrain || (!terrain.movement.walkable && !isClosedDoor)) {
            return false;
        }

        const occupants = this.spatialIndex.getEntitiesAt(x, y, z);

        return occupants.every((id) => id === playerId);
    }
}
