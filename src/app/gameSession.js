import { EventBus } from "../core/eventBus.js";
import { EntityManager } from "../ecs/entityManager.js";
import { PositionComponent } from "../components/positionComponent.js";
import { MovementComponent } from "../components/movementComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";
import { SpeedComponent } from "../components/speedComponent.js";
import { ActionPointComponent } from "../components/actionPointComponent.js";
import { AttributeComponent } from "../components/attributeComponent.js";
import { ExperienceComponent } from "../components/experienceComponent.js";
import { ResourcePoolComponent } from "../components/resourcePoolComponent.js";
import { StatModifierComponent } from "../components/statModifierComponent.js";
import { InventoryComponent } from "../components/inventoryComponent.js";
import { EquipmentComponent } from "../components/equipmentComponent.js";
import { PlayerActionSystem } from "../systems/playerActionSystem.js";
import { EnemyFactory } from "../systems/enemyFactory.js";
import { StatResolver } from "../systems/statResolver.js";
import { EquipmentSystem } from "../systems/equipmentSystem.js";
import { SkillSystem } from "../systems/skillSystem.js";
import { LootSystem, extractEntityHeldItems } from "../systems/lootSystem.js";
import { getSkillDefinition } from "../skills/skillDefinitions.js";
import { EQUIPMENT_SLOT_MAP } from "../items/equipmentSlots.js";
import {
    createItemInstance,
    STARTER_PLAYER_LOADOUT,
} from "../items/itemDefinitions.js";
import {
    DEFAULT_PLAYER_BASE_ATTRIBUTES,
    REGEN_OUT_OF_COMBAT_TICKS,
    REGEN_TICK_INTERVAL_TICKS,
    RESOURCE_TURN_TICKS,
    computeHitChance,
    resolveMitigatedDamage,
    rollOutOfCombatRegen,
} from "../systems/attributeRules.js";
import { ActionTimingResolver } from "../systems/actionTimingResolver.js";
import { InteractionResolver } from "../systems/interactionResolver.js";
import { MaterialRegistry } from "../materials/materialRegistry.js";
import { ProcessDefinitionRegistry } from "../processes/processDefinitionRegistry.js";
import { registerStandardProcessDefinitions } from "../processes/standardProcessDefinitions.js";
import { SimulationClock } from "../temporal/simulationClock.js";
import { TurnScheduler } from "../temporal/turnScheduler.js";
import {
    createWorldSeed,
    deriveSeed,
    SeededRandom,
} from "../world/seededRandom.js";
import { DungeonLevelManager } from "../world/dungeonLevelManager.js";
import { createDungeonLevel } from "../world/dungeonLevelFactory.js";
import { createFloorContext } from "./floorContextFactory.js";

export const PLAYER_VISION_RANGE = 8;
export const BASE_TURN_TICKS = 100;

/**
 * Owns live game state, world-time simulation clock, relative-speed turn
 * scheduler, floor management, and player/enemy actions.
 */
export class GameSession {
    constructor({
        terrainRegistry,
        enemyArchetypeRegistry,
        settings,
        translator,
        characterConfig = {},
        worldSeed = null,
        combatRandom = null,
        onLog,
        onDoorCollision,
        onFloorChanged,
        onPlayerDefeated,
    }) {
        this.terrainRegistry = terrainRegistry;
        this.enemyArchetypeRegistry = enemyArchetypeRegistry;
        this.settings = settings;
        this.translator = translator;
        this.characterConfig = { ...characterConfig };
        this.onLog = onLog;
        this.onDoorCollision = onDoorCollision;
        this.onFloorChanged = onFloorChanged;
        this.onPlayerDefeated = onPlayerDefeated;

        this.eventBus = new EventBus();
        this.worldSeed = worldSeed || createWorldSeed();
        this.combatRng = combatRandom
            ? null
            : new SeededRandom(deriveSeed(this.worldSeed, "combat"));
        this.combatRandom = combatRandom ?? (() => this.combatRng.next());
        this.defeatReported = false;
        this.runStats = {
            turnsTaken: 0,
            deepestLevel: 1,
            enemiesDefeated: 0,
            damageDealt: 0,
            damageTaken: 0,
            doorsOpened: 0,
            causeOfDeath: null,
        };
        this.entityManager = new EntityManager();
        this.enemyFactory = new EnemyFactory(
            this.entityManager,
            enemyArchetypeRegistry,
        );

        this.simulationClock = new SimulationClock(0);
        this.turnScheduler = new TurnScheduler();
        this.lastCombatWorldTime = 0;
        this.nextRegenCheckTime = REGEN_OUT_OF_COMBAT_TICKS;
        this.nextResourceTickTime = RESOURCE_TURN_TICKS;
        this.activeSkillExecution = null;
        this.statResolver = new StatResolver();
        this.equipmentSystem = new EquipmentSystem(this.statResolver);
        this.skillSystem = new SkillSystem(this.statResolver);
        this.lootSystem = new LootSystem(this.equipmentSystem);
        this.timingResolver = new ActionTimingResolver(
            this.statResolver,
            BASE_TURN_TICKS,
            { integerTicks: true },
        );

        this.materialRegistry = new MaterialRegistry();
        this.interactionResolver = new InteractionResolver(this.materialRegistry);
        this.processDefinitionRegistry = new ProcessDefinitionRegistry();
        registerStandardProcessDefinitions(this.processDefinitionRegistry);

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
            createLevel: ({ depth, seeds }) => {
                const rawCounts = {
                    cave_rat: 7,
                    cave_bat: 4,
                    goblin_scavenger: 4,
                    orc_raider: depth >= 2 ? 2 : 1,
                };
                const enemyCounts = Object.fromEntries(
                    Object.entries(rawCounts).filter(([id]) =>
                        this.enemyArchetypeRegistry.has(id),
                    ),
                );

                return createDungeonLevel({
                    depth,
                    seeds,
                    entityManager: this.entityManager,
                    enemyFactory: this.enemyFactory,
                    generation: {
                        width: 70,
                        height: 40,
                        maxRooms: 12,
                    },
                    enemyCounts,
                });
            },
        });

        const firstLevel = this.dungeonLevelManager.activateLevel(1);
        const startingRoom = firstLevel.rooms[0];

        // The player is one persistent entity shared across all dungeon floors.
        this.player = this.entityManager.createEntity("Player");
        this.player.addComponent(
            new PositionComponent(
                startingRoom.x + Math.floor(startingRoom.width / 2),
                startingRoom.y + Math.floor(startingRoom.height / 2),
            ),
        );
        this.player.addComponent(new MovementComponent({ modes: ["walk"] }));
        const initialAttributes = this.characterConfig.attributes
            ? this.characterConfig.attributes
            : DEFAULT_PLAYER_BASE_ATTRIBUTES;
        this.player.addComponent(new AttributeComponent(initialAttributes));
        const startingSkills = Array.isArray(this.characterConfig.startingSkills)
            ? this.characterConfig.startingSkills
            : [];
        this.player.addComponent(
            new ExperienceComponent({ purchasedSkills: startingSkills }),
        );
        this.player.addComponent(new StatModifierComponent());
        this.player.addComponent(new InventoryComponent());
        this.player.addComponent(new EquipmentComponent());
        this.player.addComponent(new SpeedComponent(1));
        this.player.addComponent(new ActionPointComponent(100));
        this.player.addComponent(
            new CombatStatsComponent({
                damageDice: { count: 1, sides: 4, bonus: 0 },
                ...(this.characterConfig.combatStats ?? {}),
            }),
        );

        this.applyStarterLoadout();
        this.skillSystem.syncSkillModifiers(this.player);

        const derivedPlayerStats =
            this.statResolver.getDerivedCombatStats(this.player);
        this.player.addComponent(
            new HealthComponent(
                derivedPlayerStats.maxHealth,
                derivedPlayerStats.maxHealth,
            ),
        );
        this.player.addComponent(
            new ResourcePoolComponent({
                stamina: derivedPlayerStats.maxStamina,
                maxStamina: derivedPlayerStats.maxStamina,
                mana: derivedPlayerStats.maxMana,
                maxMana: derivedPlayerStats.maxMana,
            }),
        );

        firstLevel.spatialIndex.addEntity(this.player);
        firstLevel.context = this.buildFloorContext(firstLevel);
        firstLevel.lastWorldTime = 0;

        this.activeLevel = firstLevel;
        this.activeContext = firstLevel.context;
        this.populateFloorHumanoidGear(firstLevel);

        this.turnScheduler.scheduleActor(this.player.id, 0);
        this.scheduleFloorEnemies(firstLevel, 0);

        this.playerActionSystem = new PlayerActionSystem({
            entityManager: this.entityManager,
        });
        this.registerPlayerActions();
        this.updatePlayerVisibility();
    }

    /** Looks up a localized string using the configured translator. */
    t(key, params = {}) {
        return this.translator.t(key, params);
    }

    /** Logs a translated message tagged with the current simulation `worldTime`. */
    log(key, params = {}, options = {}) {
        this.onLog?.(this.t(key, params), {
            worldTime: this.simulationClock.worldTime,
            ...options,
        });
    }

    /** Logs a raw error message at the current `worldTime`. */
    logError(message) {
        this.onLog?.(message, {
            worldTime: this.simulationClock.worldTime,
            category: "system",
        });
    }

    /** Equips starter weapon + 2 rings and puts trade-off test armor into backpack. */
    applyStarterLoadout() {
        if (this.characterConfig.includeStarterGear === false) return;

        const inventory = this.player.getComponent(InventoryComponent);
        const equipment = this.player.getComponent(EquipmentComponent);
        if (!inventory || !equipment) return;

        for (const entry of STARTER_PLAYER_LOADOUT.equipped) {
            const item = createItemInstance(entry.itemId);
            equipment.equip(entry.slotId, item);
        }

        for (const itemId of STARTER_PLAYER_LOADOUT.backpack) {
            inventory.addItem(createItemInstance(itemId));
        }

        this.equipmentSystem.syncEntityStats(this.player);
    }

    /** Equips all humanoid enemies on `level` using shared Inventory + Equipment + Luck. */
    populateFloorHumanoidGear(level) {
        if (!level || level.humanoidsGeared) return;
        level.humanoidsGeared = true;

        const playerLuck =
            this.statResolver.getEffectiveAttributes(this.player).luck ?? 0;

        for (const enemy of level.spatialIndex.getEntitiesWith(
            PositionComponent,
            EnemyComponent,
        )) {
            const enemyComp = enemy.getComponent(EnemyComponent);
            if (!enemyComp?.isHumanoid) continue;

            const def = this.enemyArchetypeRegistry.get(
                enemyComp.getArchetypeId(),
            );
            const enemyDifficulty = def?.xpReward
                ? Math.max(1, def.xpReward / 15)
                : 1;
            this.lootSystem.populateHumanoidGear(enemy, {
                lootProfile: def?.lootProfile ?? "weak",
                depth: level.depth,
                enemyDifficulty,
                playerLuck,
                random: this.combatRandom,
            });
        }
    }

    /** Builds a tile coordinate key for `groundItems` maps. */
    getGroundTileKey(x, y, z = 0) {
        return `${x},${y},${z}`;
    }

    /** Ensures `level.groundItems` exists and appends `item` at `(x, y, z)`. */
    addGroundItem(level, x, y, z, item) {
        if (!level.groundItems) {
            level.groundItems = new Map();
        }
        const key = this.getGroundTileKey(x, y, z ?? 0);
        if (!level.groundItems.has(key)) {
            level.groundItems.set(key, []);
        }
        level.groundItems.get(key).push(item);
    }

    /** Returns ground items resting on `(x, y, z)` on `level`. */
    getGroundItemsAt(x, y, z = 0, level = this.activeLevel) {
        if (!level?.groundItems) return [];
        const list = level.groundItems.get(this.getGroundTileKey(x, y, z));
        return list ? [...list] : [];
    }

    /** Returns one top render marker per ground tile holding items on `level`. */
    getAllGroundItemMarkers(level = this.activeLevel) {
        if (!level?.groundItems) return [];
        const markers = [];
        for (const [key, stack] of level.groundItems.entries()) {
            if (!stack || stack.length === 0) continue;
            const [x, y, z] = key.split(",").map(Number);
            const topItem = stack[stack.length - 1];
            markers.push({
                x,
                y,
                z,
                glyph: topItem.glyph,
                color: topItem.color,
            });
        }
        return markers;
    }

    /** Rolls item survival via Luck, depth, and enemy difficulty on defeated enemies. */
    handleEnemyLootDrops(
        heldItems,
        position,
        enemyName,
        { enemyDifficulty = 1 } = {},
    ) {
        if (!heldItems || heldItems.length === 0 || !position) return;

        const playerLuck =
            this.statResolver.getEffectiveAttributes(this.player).luck ?? 0;
        const { dropped } = this.lootSystem.rollEnemyDrops(heldItems, {
            playerLuck,
            depth: this.activeLevel.depth,
            enemyDifficulty,
            random: this.combatRandom,
        });

        if (dropped.length === 0) return;

        for (const item of dropped) {
            this.addGroundItem(
                this.activeLevel,
                position.x,
                position.y,
                position.z ?? 0,
                item,
            );
        }

        this.log(
            "log.enemyDrops",
            {
                enemy: enemyName,
                items: dropped.map((item) => item.name).join(", "),
            },
            { category: "loot" },
        );
    }

    /** Creates a floor-scoped ground loot bridge so humanoid enemies can scoop and equip drops. */
    buildLootAccess(level) {
        return {
            pickupItemsOnTile: (enemy, enemyPosition) => {
                if (!level?.groundItems || !enemyPosition) return [];
                const key = this.getGroundTileKey(
                    enemyPosition.x,
                    enemyPosition.y,
                    enemyPosition.z ?? 0,
                );
                const stack = level.groundItems.get(key);
                if (!stack || stack.length === 0) return [];

                const events = [];
                for (let i = stack.length - 1; i >= 0; i--) {
                    const item = stack[i];
                    if (
                        !this.equipmentSystem.canCarryAdditionalWeight(
                            enemy,
                            item.weight ?? 0,
                        )
                    ) {
                        continue;
                    }
                    const outcome = this.lootSystem.acquireGroundItemForActor(
                        enemy,
                        item,
                    );
                    if (outcome.pickedUp) {
                        stack.splice(i, 1);
                        events.push(outcome);
                    }
                }

                if (stack.length === 0) {
                    level.groundItems.delete(key);
                }

                return events;
            },
            findVisibleUpgradeLoot: (
                enemy,
                enemyPosition,
                perceptionSystem,
                perceptionRange,
            ) => {
                if (!level?.groundItems || level.groundItems.size === 0) {
                    return null;
                }

                const z = enemyPosition.z ?? 0;
                let bestTarget = null;
                let bestDistance = Infinity;

                for (const [key, stack] of level.groundItems.entries()) {
                    if (!stack || stack.length === 0) continue;
                    const [x, y, itemZ] = key.split(",").map(Number);
                    if (itemZ !== z) continue;

                    const distance = Math.max(
                        Math.abs(x - enemyPosition.x),
                        Math.abs(y - enemyPosition.y),
                    );
                    if (distance === 0 || distance > perceptionRange) continue;
                    if (distance >= bestDistance) continue;

                    const hasUpgrade = stack.some(
                        (item) =>
                            this.lootSystem.findUpgradeSlotForActor(
                                enemy,
                                item,
                            ) !== null &&
                            this.equipmentSystem.canCarryAdditionalWeight(
                                enemy,
                                item.weight ?? 0,
                            ),
                    );
                    if (!hasUpgrade) continue;

                    const targetPos = { x, y, z: itemZ };
                    if (
                        perceptionSystem.canSee(
                            enemyPosition,
                            targetPos,
                            perceptionRange,
                        )
                    ) {
                        bestDistance = distance;
                        bestTarget = targetPos;
                    }
                }

                return bestTarget;
            },
        };
    }

    /** Creates the floor-scoped gameplay systems for `level`. */
    buildFloorContext(level) {
        return createFloorContext({
            level,
            entityManager: this.entityManager,
            terrainRegistry: this.terrainRegistry,
            enemyArchetypeRegistry: this.enemyArchetypeRegistry,
            processDefinitionRegistry: this.processDefinitionRegistry,
            interactionResolver: this.interactionResolver,
            statResolver: this.statResolver,
            combatRandom: this.combatRandom,
            lootAccess: this.buildLootAccess(level),
            player: this.player,
            isPlayerInvulnerable: () => this.isPlayerInvulnerable(),
            eventBus: this.eventBus,
            perceptionRange: PLAYER_VISION_RANGE,
        });
    }

    /** Returns true when player damage is blocked (dev mode or Dash i-frames). */
    isPlayerInvulnerable() {
        return (
            this.devState.invulnerable ||
            Boolean(this.activeSkillExecution?.invulnerable)
        );
    }

    /** Registers all unscheduled active enemies on `level` at `startTime`. */
    scheduleFloorEnemies(level, startTime = this.simulationClock.worldTime) {
        for (const entity of level.spatialIndex.getEntitiesWith(
            PositionComponent,
            EnemyComponent,
        )) {
            if (!this.turnScheduler.hasActor(entity.id)) {
                this.turnScheduler.scheduleActor(entity.id, startTime);
            }
        }
    }

    /** Initiative tie-breaker: higher effective `maximumAP` acts first on same tick. */
    getTieBreakScore(entityId) {
        const entity = this.entityManager.getEntity(entityId);
        if (!entity || !entity.hasComponent(ActionPointComponent)) {
            return 100;
        }
        return this.statResolver.getEffectiveStat(entity, "maximumAP");
    }

    /** Registers `"open_door"`, `"close_door"`, `"wait"`, and `"move"` handlers. */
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

        this.playerActionSystem.registerAction("pickup", ({ entity }) => {
            const pos = entity.getComponent(PositionComponent);
            const key = this.getGroundTileKey(pos.x, pos.y, pos.z);
            const stack = this.activeLevel.groundItems?.get(key);

            if (!stack || stack.length === 0) {
                return {
                    success: false,
                    reason: "nothing_to_pickup",
                    actionCost: 0,
                    executionDelay: 0,
                };
            }

            const item = stack[stack.length - 1];
            if (!this.equipmentSystem.canCarryAdditionalWeight(entity, item.weight ?? 0)) {
                return {
                    success: false,
                    reason: "too_heavy",
                    item,
                    actionCost: 0,
                    executionDelay: 0,
                };
            }

            stack.pop();
            if (stack.length === 0) {
                this.activeLevel.groundItems.delete(key);
            }

            entity.getComponent(InventoryComponent).addItem(item);
            return {
                success: true,
                item,
                actionCost: 0,
                executionDelay: 0,
            };
        });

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

                // Bump-to-open: walking into a closed door attempts to open it immediately
                // and only triggers the collision popup if opening fails (e.g., locked).
                if (destinationTerrain === "door") {
                    const doorResult = this.activeContext.doorSystem.openDoor(
                        entity.id,
                        parameters.dx,
                        parameters.dy,
                    );
                    if (doorResult.success) {
                        return {
                            ...doorResult,
                            isAttack: false,
                            isDoorOpen: true,
                            actionCost: 100,
                            executionDelay: 0,
                        };
                    }
                    return {
                        success: false,
                        reason: "door_open_failed",
                        doorFailureReason: doorResult.reason,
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

    /** Returns true when the clock has reached the player's scheduled turn. */
    isWaitingForPlayerInput() {
        if (!this.isPlayerAlive()) return false;

        const actor = this.turnScheduler.getActor(this.player.id);
        return (
            Boolean(actor) &&
            !actor.pendingAction &&
            actor.nextTurnTime === this.simulationClock.worldTime
        );
    }

    /** Returns true if any active enemy on the current floor is visible to the player. */
    hasVisibleEnemies() {
        const playerPosition = this.player.getComponent(PositionComponent);
        const enemies = this.activeContext.spatialIndex.getEntitiesWith(
            PositionComponent,
            EnemyComponent,
        );

        for (const enemy of enemies) {
            const enemyPos = enemy.getComponent(PositionComponent);
            if (
                this.activeContext.perceptionSystem.canSee(
                    playerPosition,
                    enemyPos,
                    PLAYER_VISION_RANGE,
                )
            ) {
                return true;
            }
        }

        return false;
    }

    /** Grants experience to the player and logs level-ups/unlocked point types. */
    awardXp(amount) {
        if (!Number.isFinite(amount) || amount <= 0 || !this.isPlayerAlive()) {
            return null;
        }

        const exp = this.player.getComponent(ExperienceComponent);
        const result = exp.grantXp(amount);

        if (result.xpGained > 0) {
            this.log(
                "log.gainedXp",
                { xp: result.xpGained },
                { category: "progression" },
            );
        }

        if (result.levelsGained > 0) {
            const health = this.player.getComponent(HealthComponent);
            if (health && health.isAlive) {
                health.current = health.maximum;
            }
            this.log(
                result.skillPointsGained > 0
                    ? "log.levelUpWithSkill"
                    : "log.levelUp",
                { level: result.newLevel },
                { category: "progression" },
            );
        }

        return result;
    }

    /** Spends 1 level-up attribute point to raise `attributeId` by +1 (uncapped). */
    spendLevelUpAttributePoint(attributeId) {
        if (!this.isPlayerAlive()) return false;

        const exp = this.player.getComponent(ExperienceComponent);
        const attrs = this.player.getComponent(AttributeComponent);
        if (!exp || !attrs) return false;

        let currentRank;
        try {
            currentRank = attrs.getAttribute(attributeId);
        } catch {
            return false;
        }

        if (!exp.spendAttributePoint()) return false;

        const nextRank = currentRank + 1;
        attrs.setAttribute(attributeId, nextRank);

        const health = this.player.getComponent(HealthComponent);
        const resources = this.player.getComponent(ResourcePoolComponent);
        const derived = this.statResolver.getDerivedCombatStats(this.player);
        const maxDelta = Math.max(0, derived.maxHealth - health.maximum);
        health.maximum = derived.maxHealth;
        health.current = Math.min(health.maximum, health.current + maxDelta);

        if (resources) {
            const stamDelta = Math.max(0, derived.maxStamina - resources.maxStamina);
            const manaDelta = Math.max(0, derived.maxMana - resources.maxMana);
            resources.syncMaxima(derived.maxStamina, derived.maxMana);
            resources.restoreStamina(stamDelta);
            resources.restoreMana(manaDelta);
        }

        const attrLabel = this.t(`attr.${attributeId}`);
        this.log(
            "log.attributeRaised",
            { attribute: attrLabel, value: nextRank },
            { category: "progression" },
        );

        return true;
    }

    /** Spends 1 skill point to learn `skillId` (respecting tier lock, parent skill, & stacks). */
    buySkill(skillId) {
        if (!this.isPlayerAlive()) return false;

        const outcome = this.skillSystem.learnSkill(this.player, skillId);
        if (!outcome.success) {
            if (outcome.reason === "tier_locked") {
                const def = getSkillDefinition(skillId);
                this.log(
                    "log.skillTierLocked",
                    {
                        skill: def?.name ?? skillId,
                        level: outcome.requiredLevel,
                    },
                    { category: "progression" },
                );
            } else if (outcome.reason === "missing_parent_skill") {
                const parent = getSkillDefinition(outcome.parentSkillId);
                this.log(
                    "log.skillMissingParent",
                    { parent: parent?.name ?? outcome.parentSkillId },
                    { category: "progression" },
                );
            }
            return false;
        }

        this.log(
            "log.skillLearned",
            { skill: outcome.skill.name },
            { category: "progression" },
        );
        return true;
    }

    /** Removes any enemies killed outside direct combat (e.g. fire/poison processes). */
    cleanupDefeatedFloorEnemies() {
        for (const enemy of this.activeContext.spatialIndex.getEntitiesWith(
            PositionComponent,
            EnemyComponent,
        )) {
            const health = enemy.getComponent(HealthComponent);
            if (!health || health.isAlive) continue;

            const xpReward = enemy.getComponent(EnemyComponent)?.xpReward ?? 0;
            const enemyPos = enemy.getComponent(PositionComponent);
            const enemyPosSnapshot = enemyPos
                ? { x: enemyPos.x, y: enemyPos.y, z: enemyPos.z }
                : null;
            const heldItems = extractEntityHeldItems(enemy);
            const enemyName =
                this.enemyArchetypeRegistry.get(
                    enemy.getComponent(EnemyComponent)?.getArchetypeId(),
                )?.name ?? enemy.name;

            this.activeContext.spatialIndex.removeEntity(enemy.id);
            this.entityManager.destroyEntity(enemy.id);
            this.turnScheduler.removeActor(enemy.id);
            this.handleEnemyLootDrops(heldItems, enemyPosSnapshot, enemyName);
            this.awardXp(xpReward);
        }
    }

    /**
     * Executes and logs a single scheduled enemy turn, returning whether a
     * visible/notable enemy action occurred (for adaptive wave speed) and the
     * timing recovery cost.
     */
    processEnemyTurn(enemy, eventTime) {
        if (
            !enemy ||
            !enemy.active ||
            this.activeContext.spatialIndex.getPosition(enemy.id) === null
        ) {
            this.turnScheduler.removeActor(enemy?.id);
            return { notable: false };
        }

        // Stunned enemies lose turns until `stunnedUntilTime`.
        if (enemy.stunnedUntilTime && eventTime < enemy.stunnedUntilTime) {
            this.turnScheduler.scheduleActor(enemy.id, enemy.stunnedUntilTime);
            return { notable: false };
        }

        const aiResult = this.activeContext.enemyAISystem.takeTurn(
            enemy,
            this.player.id,
        );

        let notable = false;

        if (aiResult?.lootEvents?.length > 0) {
            const playerPos = this.player.getComponent(PositionComponent);
            const enemyPos = enemy.getComponent(PositionComponent);
            if (
                enemyPos &&
                this.activeContext.perceptionSystem.canSee(
                    playerPos,
                    enemyPos,
                    PLAYER_VISION_RANGE,
                )
            ) {
                notable = true;
                for (const evt of aiResult.lootEvents) {
                    this.log(
                        evt.equipped
                            ? "log.enemyEquippedItem"
                            : "log.enemyLootedItem",
                        {
                            attacker: aiResult.enemyName,
                            item: evt.item.name,
                        },
                        { category: "loot", worldTime: eventTime },
                    );
                }
            }
        }

        if (aiResult?.action === "attack" && aiResult.success) {
            notable = true;
            this.recordPlayerCombatActivity(eventTime);
            if (aiResult.hit === false) {
                this.log(
                    "log.enemyDodge",
                    { attacker: aiResult.enemyName },
                    { category: "combat", worldTime: eventTime },
                );
            } else if (aiResult.invulnerable || aiResult.damage === 0) {
                this.log(
                    "log.enemyMissPlayer",
                    { attacker: aiResult.enemyName },
                    { category: "combat", worldTime: eventTime },
                );
            } else {
                this.runStats.damageTaken += aiResult.damage;
                this.log(
                    "log.enemyHitPlayer",
                    {
                        attacker: aiResult.enemyName,
                        damage: aiResult.damage,
                    },
                    { category: "combat", worldTime: eventTime },
                );
            }
        } else if (aiResult?.action === "open_door" && aiResult.success) {
            notable = true;
            this.log(
                "log.enemyOpenedDoor",
                { attacker: aiResult.enemyName },
                { category: "door", worldTime: eventTime },
            );
        } else if (aiResult?.action === "move" && aiResult.success) {
            const playerPos = this.player.getComponent(PositionComponent);
            const enemyPos = enemy.getComponent(PositionComponent);
            if (
                this.activeContext.perceptionSystem.canSee(
                    playerPos,
                    enemyPos,
                    PLAYER_VISION_RANGE,
                )
            ) {
                notable = true;
            }
        }

        if (!this.isPlayerAlive()) {
            const cause = aiResult?.enemyName
                ? this.t("death.slainByEnemy", { attacker: aiResult.enemyName })
                : this.t("death.unknown");
            this.handlePlayerDefeat(cause, eventTime);
            return { notable: true, playerDefeated: true };
        }

        const timing = this.timingResolver.resolve(enemy, {
            actionCost: aiResult?.actionCost ?? 100,
            executionDelay: aiResult?.executionDelay ?? 0,
        });

        this.turnScheduler.scheduleActor(
            enemy.id,
            eventTime + timing.recoveryTime,
        );

        return { notable };
    }

    /** Records defeat cause, logs death, and emits the run summary once. */
    handlePlayerDefeat(cause, eventTime = this.simulationClock.worldTime) {
        if (!this.runStats.causeOfDeath) {
            this.runStats.causeOfDeath = cause || this.t("death.unknown");
        }

        if (!this.defeatReported) {
            this.defeatReported = true;
            this.log(
                "log.playerDefeated",
                {},
                { category: "combat", worldTime: eventTime },
            );
            this.onPlayerDefeated?.(this.getRunSummary());
        }
    }

    /** Records active combat or visible danger and resets the out-of-combat regen timer. */
    recordPlayerCombatActivity(worldTime = this.simulationClock.worldTime) {
        this.lastCombatWorldTime = Math.max(
            this.lastCombatWorldTime,
            worldTime,
        );
        this.nextRegenCheckTime = Math.max(
            this.nextRegenCheckTime,
            this.lastCombatWorldTime + REGEN_OUT_OF_COMBAT_TICKS,
        );
    }

    /** Rolls one 5-turn Constitution + Luck HP regeneration test at `worldTime`. */
    tryOutOfCombatRegenAt(worldTime) {
        const health = this.player.getComponent(HealthComponent);
        if (!health || !health.isAlive || health.current >= health.maximum) {
            return 0;
        }

        const attributes = this.statResolver.getEffectiveAttributes(this.player);
        const amount = rollOutOfCombatRegen({
            constitution: attributes.constitution ?? 0,
            luck: attributes.luck ?? 0,
            random: this.combatRandom,
        });
        if (amount <= 0) return 0;

        const healed = Math.min(amount, health.maximum - health.current);
        if (healed > 0) {
            health.current += healed;
            this.log(
                "log.hpRegenerated",
                { amount: healed },
                { category: "healing", worldTime },
            );
        }
        return healed;
    }

    /** Recovers 1 Stamina and max(1, floor(1% maxMana)) per 100-tick turn. */
    regeneratePlayerResources() {
        const resources = this.player.getComponent(ResourcePoolComponent);
        if (!resources || !this.isPlayerAlive()) return;
        resources.restoreStamina(1);
        const manaPerTurn = Math.max(1, Math.floor(resources.maxMana * 0.01));
        resources.restoreMana(manaPerTurn);
    }

    /** Advances ongoing floor processes to `worldTime` and tracks player HP loss. */
    stepWorldProcessesAt(worldTime) {
        const health = this.player.getComponent(HealthComponent);
        const hpBefore = health.current;

        this.simulationClock.advanceTo(worldTime);
        this.activeContext.processSystem.update({ worldTime });
        this.cleanupDefeatedFloorEnemies();

        const hpLost = Math.max(0, hpBefore - health.current);
        if (hpLost > 0) {
            this.runStats.damageTaken += hpLost;
        }

        if (!this.isPlayerAlive()) {
            this.handlePlayerDefeat(
                this.t("death.succumbedToEffect"),
                worldTime,
            );
            return true;
        }

        while (worldTime >= this.nextResourceTickTime) {
            this.nextResourceTickTime += RESOURCE_TURN_TICKS;
            this.regeneratePlayerResources();
        }

        if (hpLost > 0 || this.hasVisibleEnemies()) {
            this.recordPlayerCombatActivity(worldTime);
        } else {
            while (worldTime >= this.nextRegenCheckTime) {
                const checkTime = this.nextRegenCheckTime;
                this.nextRegenCheckTime += REGEN_TICK_INTERVAL_TICKS;
                this.tryOutOfCombatRegenAt(checkTime);
            }
        }

        return false;
    }

    /**
     * Advances the simulation clock up to `targetTime` (or stops earlier if the
     * player's next turn arrives or the player is defeated), processing every
     * scheduled enemy turn, delayed action, and ProcessSystem tick in order.
     *
     * @param {number} targetTime - Target tick to advance toward.
     * @returns {{ reachedPlayerTurn: boolean, playerDefeated: boolean, notableEnemyActivity: boolean }}
     */
    advanceClockTo(targetTime) {
        let notableEnemyActivity = this.hasVisibleEnemies();

        while (this.isPlayerAlive()) {
            const event = this.turnScheduler.popNextDueEvent(
                targetTime,
                (entityId) => this.getTieBreakScore(entityId),
            );

            if (!event) {
                break;
            }

            if (event.time > this.simulationClock.worldTime) {
                if (this.stepWorldProcessesAt(event.time)) {
                    return {
                        reachedPlayerTurn: false,
                        playerDefeated: true,
                        notableEnemyActivity,
                    };
                }
            }

            // Stop when the player's own turn arrives (unless higher-priority ties remain first).
            if (event.entityId === this.player.id && event.kind === "turn") {
                this.turnScheduler.scheduleActor(this.player.id, event.time);
                return {
                    reachedPlayerTurn: true,
                    playerDefeated: false,
                    notableEnemyActivity,
                };
            }

            if (event.kind === "pending_action") {
                const actor = this.entityManager.getEntity(event.entityId);
                if (!actor || !actor.active) {
                    this.turnScheduler.removeActor(event.entityId);
                    continue;
                }

                if (
                    event.entityId === this.player.id &&
                    event.payload?.skillStep
                ) {
                    this.resolvePendingSkillStep(event.time, event.payload);
                } else if (
                    event.entityId === this.player.id &&
                    event.payload?.actionId
                ) {
                    const result = this.playerActionSystem.execute(
                        this.player.id,
                        event.payload.actionId,
                        event.payload.parameters ?? {},
                    );
                    this.logPlayerActionOutcome(
                        event.payload.actionId,
                        result,
                    );
                    this.turnScheduler.scheduleActor(
                        this.player.id,
                        event.time + event.recoveryTime,
                    );
                }
                continue;
            }

            // Enemy turn event.
            const enemy = this.entityManager.getEntity(event.entityId);
            const outcome = this.processEnemyTurn(enemy, event.time);
            if (outcome.notable) {
                notableEnemyActivity = true;
            }
            if (outcome.playerDefeated) {
                return {
                    reachedPlayerTurn: false,
                    playerDefeated: true,
                    notableEnemyActivity,
                };
            }
        }

        if (targetTime > this.simulationClock.worldTime && this.isPlayerAlive()) {
            if (this.stepWorldProcessesAt(targetTime)) {
                return {
                    reachedPlayerTurn: false,
                    playerDefeated: true,
                    notableEnemyActivity,
                };
            }
        }

        return {
            reachedPlayerTurn: this.isWaitingForPlayerInput(),
            playerDefeated: !this.isPlayerAlive(),
            notableEnemyActivity,
        };
    }

    /** Logs non-movement player outcomes and updates run combat/door statistics. */
    logPlayerActionOutcome(actionId, result) {
        if (!result?.success) return;

        if (actionId === "move") {
            if (result.isDoorOpen) {
                this.runStats.doorsOpened += 1;
                this.log("log.doorOpened", {}, { category: "door" });
                return;
            }
            if (result.isAttack) {
                this.recordPlayerCombatActivity();
                if (result.hit === false) {
                    this.log(
                        "log.combatMissEnemy",
                        { target: result.targetName },
                        { category: "combat" },
                    );
                    return;
                }

                if (typeof result.damage === "number" && result.damage > 0) {
                    this.runStats.damageDealt += result.damage;
                }

                if (result.targetDestroyed) {
                    this.runStats.enemiesDefeated += 1;
                    this.turnScheduler.removeActor(result.targetId);
                    this.log(
                        "log.combatDefeatEnemy",
                        { target: result.targetName },
                        { category: "combat" },
                    );
                    this.handleEnemyLootDrops(
                        result.targetDrops,
                        result.targetPosition,
                        result.targetName,
                        {
                            enemyDifficulty: result.targetXpReward
                                ? Math.max(1, result.targetXpReward / 15)
                                : 1,
                        },
                    );
                    this.awardXp(result.targetXpReward ?? 0);
                } else {
                    const offhandSuffix = result.offhandStrike?.hit
                        ? this.t("ui.offhandStrikeHit", {
                              damage: result.offhandStrike.damage,
                          })
                        : "";
                    this.onLog?.(
                        `${this.t("log.combatHitEnemy", {
                            target: result.targetName,
                            damage: result.damage,
                        })}${offhandSuffix}`,
                        {
                            worldTime: this.simulationClock.worldTime,
                            category: "combat",
                        },
                    );
                }
            }
            // Normal footsteps are intentionally omitted from the log.
            return;
        }

        if (actionId === "open_door" || actionId === "close_door") {
            if (actionId === "open_door") {
                this.runStats.doorsOpened += 1;
            }

            this.log(
                actionId === "open_door"
                    ? "log.doorOpened"
                    : "log.doorClosed",
                {},
                { category: "door" },
            );
            return;
        }

        if (actionId === "wait") {
            this.log("log.wait", {}, { category: "movement" });
            return;
        }

        if (actionId === "pickup" && result.item) {
            this.log(
                "log.pickedUp",
                { item: result.item.name },
                { category: "loot" },
            );
        }
    }

    /** Returns ground items resting directly on the player's current tile. */
    getGroundItemsAtPlayer() {
        if (!this.player) return [];
        const pos = this.player.getComponent(PositionComponent);
        if (!pos) return [];
        return this.getGroundItemsAt(pos.x, pos.y, pos.z);
    }

    /** Instantly picks up one item (`instanceId` or top stack entry) at 0 time cost. */
    pickupGroundItem(instanceId = null) {
        if (!this.isPlayerAlive()) return false;

        const pos = this.player.getComponent(PositionComponent);
        const key = this.getGroundTileKey(pos.x, pos.y, pos.z);
        const stack = this.activeLevel.groundItems?.get(key);

        if (!stack || stack.length === 0) {
            this.log("log.nothingToPickup", {}, { category: "loot" });
            return false;
        }

        const index =
            instanceId === null
                ? stack.length - 1
                : stack.findIndex((item) => item.instanceId === instanceId);
        if (index === -1) return false;

        const item = stack[index];
        if (
            !this.equipmentSystem.canCarryAdditionalWeight(
                this.player,
                item.weight ?? 0,
            )
        ) {
            this.log("log.tooHeavy", { item: item.name }, { category: "loot" });
            return false;
        }

        stack.splice(index, 1);
        if (stack.length === 0) {
            this.activeLevel.groundItems.delete(key);
        }

        this.player.getComponent(InventoryComponent).addItem(item);
        this.log("log.pickedUp", { item: item.name }, { category: "loot" });
        return true;
    }

    /** Instantly picks up all carryable items at the player's current tile at 0 time cost. */
    pickupAllGroundItems() {
        if (!this.isPlayerAlive()) return false;

        const items = this.getGroundItemsAtPlayer();
        if (items.length === 0) {
            this.log("log.nothingToPickup", {}, { category: "loot" });
            return false;
        }

        let pickedCount = 0;
        for (let i = items.length - 1; i >= 0; i--) {
            if (this.pickupGroundItem(items[i].instanceId)) {
                pickedCount += 1;
            }
        }
        return pickedCount > 0;
    }

    /** Attempts to pick up the top item under the player immediately (0 ticks). */
    preparePickupItem() {
        this.pickupItemsAtPlayer();
        return { accepted: false };
    }

    /** Instantly picks up the top ground item at the player's position (0 ticks). */
    pickupItemsAtPlayer() {
        return this.pickupGroundItem(null);
    }

    /** Equips an item from the player's backpack into `slotId` (or auto-matched slot). */
    equipPlayerItem(instanceId, slotId = null) {
        if (!this.isPlayerAlive()) return false;

        const outcome = this.equipmentSystem.equipFromInventory(
            this.player,
            instanceId,
            slotId,
        );
        if (!outcome.success) {
            if (outcome.reason === "strength_too_low") {
                this.log(
                    "log.requiresStrength",
                    {
                        req: outcome.requiredStrength,
                        item: outcome.item.name,
                    },
                    { category: "loot" },
                );
            }
            return false;
        }

        const slotLabel =
            EQUIPMENT_SLOT_MAP[outcome.slotId]?.label ?? outcome.slotId;
        this.log(
            "log.equippedItem",
            { item: outcome.item.name, slot: slotLabel },
            { category: "loot" },
        );
        return true;
    }

    /** Unequips an item from `slotId` back into the player's backpack. */
    unequipPlayerSlot(slotId) {
        if (!this.isPlayerAlive()) return false;

        const outcome = this.equipmentSystem.unequipToInventory(
            this.player,
            slotId,
        );
        if (!outcome.success) return false;

        this.log(
            "log.unequippedItem",
            { item: outcome.item.name },
            { category: "loot" },
        );
        return true;
    }

    /** Drops a carried backpack item onto the player's current dungeon tile. */
    dropPlayerItem(instanceId) {
        if (!this.isPlayerAlive()) return false;

        const inventory = this.player.getComponent(InventoryComponent);
        const removed = inventory?.removeItem(instanceId);
        if (!removed) return false;

        const pos = this.player.getComponent(PositionComponent);
        this.addGroundItem(this.activeLevel, pos.x, pos.y, pos.z, removed);
        this.log(
            "log.droppedItem",
            { item: removed.name },
            { category: "loot" },
        );
        return true;
    }

    /**
     * Executes and schedules a player move/attack step without yet advancing
     * the world clock (used by `TickWaveController` for smooth tick playback).
     */
    prepareMovePlayer(dx, dy) {
        if (!this.isWaitingForPlayerInput()) {
            return { accepted: false };
        }

        const result = this.playerActionSystem.execute(this.player.id, "move", {
            dx,
            dy,
        });

        if (!result.success) {
            if (result.reason === "door_open_failed") {
                this.onDoorCollision?.(dx, dy);
                return { accepted: false };
            }

            if (
                result.reason === "impassable_terrain" ||
                result.reason === "occupied"
            ) {
                this.log("log.blocked", {}, { category: "movement" });
            }

            return { accepted: false };
        }

        this.logPlayerActionOutcome("move", result);
        return this.schedulePlayerRecovery(result);
    }

    /** Executes and schedules a door open/close action without advancing the clock. */
    prepareDoorAction(actionId, dx, dy) {
        if (!this.isWaitingForPlayerInput()) {
            return { accepted: false };
        }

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
            return { accepted: false };
        }

        this.logPlayerActionOutcome(actionId, result);
        return this.schedulePlayerRecovery(result);
    }

    /** Executes and schedules a single turn wait without advancing the clock. */
    prepareWaitTurn() {
        if (!this.isWaitingForPlayerInput()) {
            return { accepted: false };
        }

        const result = this.playerActionSystem.execute(this.player.id, "wait");
        if (!result.success) return { accepted: false };

        this.logPlayerActionOutcome("wait", result);
        return this.schedulePlayerRecovery(result);
    }

    /** Returns true if `(x, y, z)` is walkable terrain regardless of occupying creatures. */
    isTileWalkableTerrain(x, y, z) {
        const world = this.activeContext.spatialIndex.world;
        if (!world.isInBounds(x, y, z)) return false;
        const terrain = this.terrainRegistry.get(world.getTerrain(x, y, z));
        return Boolean(terrain?.movement?.walkable);
    }

    /** Returns true if `(x, y, z)` is walkable terrain and free of occupying entities. */
    isTileWalkableAndEmpty(x, y, z) {
        if (!this.isTileWalkableTerrain(x, y, z)) return false;
        return this.activeContext.spatialIndex.getEntitiesAt(x, y, z).length === 0;
    }

    /** Returns true if `(x, y, z)` contains another active entity besides `excludeEntityId`. */
    hasOtherEntityAt(x, y, z, excludeEntityId = this.player?.id) {
        const occupants = this.activeContext.spatialIndex.getEntitiesAt(x, y, z);
        return occupants.some((id) => id !== excludeEntityId);
    }

    /**
     * Checks whether a creature-free landing tile exists within `steps` straight
     * along `(dx, dy)` before encountering non-walkable terrain.
     */
    hasEmptyDashLanding(startX, startY, z, dx, dy, steps) {
        for (let step = 1; step <= steps; step++) {
            const x = startX + dx * step;
            const y = startY + dy * step;
            if (!this.isTileWalkableTerrain(x, y, z)) {
                return false;
            }
            if (!this.hasOtherEntityAt(x, y, z)) {
                return true;
            }
        }
        return false;
    }

    /** Applies mitigated skill damage directly to an enemy and handles defeat/drops/XP. */
    applySkillHitToEnemy(target, rawDamage, worldTime = this.simulationClock.worldTime) {
        if (!target || !target.active) {
            return { hit: false, damage: 0, defeated: false };
        }
        const targetHealth = target.getComponent(HealthComponent);
        const targetPos = target.getComponent(PositionComponent);
        if (!targetHealth || !targetHealth.isAlive) {
            return { hit: false, damage: 0, defeated: false };
        }

        const targetCombat = this.statResolver.getDerivedCombatStats(target);
        const mitigated = resolveMitigatedDamage({
            rawDamage,
            flatArmor: targetCombat.flatArmor,
            percentArmor: targetCombat.percentArmor,
            minDamageOnHit: targetCombat.minDamageOnHit,
        });
        const damage = Math.min(mitigated, targetHealth.current);
        targetHealth.current -= damage;
        if (damage > 0) {
            this.runStats.damageDealt += damage;
        }

        const enemyComp = target.getComponent(EnemyComponent);
        const targetName =
            this.enemyArchetypeRegistry.get(enemyComp?.getArchetypeId())?.name ??
            target.name;
        const defeated = !targetHealth.isAlive;

        if (defeated && enemyComp) {
            const targetDrops = extractEntityHeldItems(target);
            const xpReward = enemyComp.xpReward ?? 0;
            const posSnap = targetPos
                ? { x: targetPos.x, y: targetPos.y, z: targetPos.z }
                : null;
            this.activeContext.spatialIndex.removeEntity(target.id);
            this.entityManager.destroyEntity(target.id);
            this.turnScheduler.removeActor(target.id);
            this.runStats.enemiesDefeated += 1;
            this.log(
                "log.combatDefeatEnemy",
                { target: targetName },
                { category: "combat", worldTime },
            );
            this.handleEnemyLootDrops(targetDrops, posSnap, targetName, {
                enemyDifficulty: xpReward ? Math.max(1, xpReward / 15) : 1,
            });
            this.awardXp(xpReward);
        }

        return { hit: true, damage, defeated, targetName };
    }

    /**
     * Validates, spends Stamina cleanly, and initiates active timed multi-step skills
     * (`"dash"` or `"bull_rush"`). Refuses without spending resources if blocked.
     */
    prepareUseSkill(skillId, { dx = 0, dy = 0 } = {}) {
        if (!this.isWaitingForPlayerInput()) {
            return { accepted: false };
        }
        if (
            !Number.isInteger(dx) ||
            !Number.isInteger(dy) ||
            Math.abs(dx) > 1 ||
            Math.abs(dy) > 1 ||
            (dx === 0 && dy === 0)
        ) {
            return { accepted: false };
        }

        const exp = this.player.getComponent(ExperienceComponent);
        const resources = this.player.getComponent(ResourcePoolComponent);
        const def = getSkillDefinition(skillId);
        if (!exp || !resources || !def || !exp.hasSkill(skillId)) {
            return { accepted: false };
        }

        const cost = def.resourceCost ?? 0;
        if (def.resource === "stamina" && !resources.hasStamina(cost)) {
            this.log("log.skillNotEnoughStamina", { cost }, { category: "combat" });
            return { accepted: false };
        }

        const pos = this.player.getComponent(PositionComponent);
        const now = this.simulationClock.worldTime;

        if (skillId === "dash") {
            const totalSteps = exp.hasSkill("long_stride") ? 4 : 3;
            const firstX = pos.x + dx;
            const firstY = pos.y + dy;
            if (
                !this.isTileWalkableTerrain(firstX, firstY, pos.z) ||
                !this.hasEmptyDashLanding(pos.x, pos.y, pos.z, dx, dy, totalSteps)
            ) {
                this.log("log.skillBlocked", {}, { category: "movement" });
                return { accepted: false };
            }

            resources.spendStamina(cost);
            const stepTicks = this.timingResolver.resolve(this.player, {
                actionCost: 25,
                executionDelay: 0,
            }).recoveryTime;

            this.activeSkillExecution = {
                type: "dash",
                dx,
                dy,
                remainingSteps: totalSteps,
                invulnerable: true,
                uncancellable: true,
            };
            this.runStats.turnsTaken += 1;
            this.log("log.dashUsed", {}, { category: "movement" });

            this.turnScheduler.schedulePendingAction(
                this.player.id,
                now + stepTicks,
                0,
                { skillStep: "dash", stepTicks },
            );

            return {
                accepted: true,
                targetTime: now + stepTicks * totalSteps,
                slowRecommended: this.hasVisibleEnemies(),
            };
        }

        if (skillId === "bull_rush") {
            // Step 1 must be open terrain without an adjacent blocking entity; no enemy required ahead.
            const firstX = pos.x + dx;
            const firstY = pos.y + dy;
            if (!this.isTileWalkableAndEmpty(firstX, firstY, pos.z)) {
                this.log("log.skillBlocked", {}, { category: "combat" });
                return { accepted: false };
            }

            resources.spendStamina(cost);
            this.recordPlayerCombatActivity(now);

            const stepTicks = this.timingResolver.resolve(this.player, {
                actionCost: 75,
                executionDelay: 0,
            }).recoveryTime;

            this.activeSkillExecution = {
                type: "bull_rush",
                dx,
                dy,
                targetId: null,
                phase: "approach",
                invulnerable: false,
                uncancellable: true,
            };
            this.runStats.turnsTaken += 1;

            this.turnScheduler.schedulePendingAction(
                this.player.id,
                now + stepTicks,
                0,
                { skillStep: "bull_rush", stepTicks },
            );

            return {
                accepted: true,
                targetTime: now + stepTicks,
                slowRecommended: this.hasVisibleEnemies(),
            };
        }

        return { accepted: false };
    }

    /** Executes an active skill synchronously until completion (for instant mode & tests). */
    executeSkillAction(skillId, parameters = {}) {
        return this.completePreparedAction(
            this.prepareUseSkill(skillId, parameters),
        );
    }

    /** Resolves one scheduled multi-step increment for an active skill (`dash` or `bull_rush`). */
    resolvePendingSkillStep(eventTime, payload) {
        if (!this.activeSkillExecution) {
            this.turnScheduler.scheduleActor(this.player.id, eventTime);
            return;
        }

        if (this.activeSkillExecution.type === "dash") {
            this.resolveDashStep(eventTime, payload);
            return;
        }

        if (this.activeSkillExecution.type === "bull_rush") {
            this.resolveChargeStep(eventTime, payload);
            return;
        }

        this.activeSkillExecution = null;
        this.turnScheduler.scheduleActor(this.player.id, eventTime);
    }

    resolveDashStep(eventTime, payload) {
        const exec = this.activeSkillExecution;
        const pos = this.player.getComponent(PositionComponent);

        const finishDashSafely = () => {
            // Never finish on the same tile as another creature: step back along dash line if needed.
            if (this.hasOtherEntityAt(pos.x, pos.y, pos.z)) {
                for (let step = 1; step <= 4; step++) {
                    const backX = pos.x - exec.dx * step;
                    const backY = pos.y - exec.dy * step;
                    if (this.isTileWalkableAndEmpty(backX, backY, pos.z)) {
                        this.activeContext.spatialIndex.moveEntity(
                            this.player.id,
                            backX,
                            backY,
                            pos.z,
                        );
                        this.updatePlayerVisibility();
                        break;
                    }
                }
            }
            this.activeSkillExecution = null;
            this.turnScheduler.scheduleActor(this.player.id, eventTime);
        };

        const nextX = pos.x + exec.dx;
        const nextY = pos.y + exec.dy;
        const canPassNext = this.isTileWalkableTerrain(nextX, nextY, pos.z);
        const nextOccupied =
            canPassNext && this.hasOtherEntityAt(nextX, nextY, pos.z);
        const canContinueBeyond =
            !nextOccupied ||
            (exec.remainingSteps > 1 &&
                this.hasEmptyDashLanding(
                    nextX,
                    nextY,
                    pos.z,
                    exec.dx,
                    exec.dy,
                    exec.remainingSteps - 1,
                ));

        if (!canPassNext || !canContinueBeyond) {
            finishDashSafely();
            return;
        }

        this.activeContext.movementSystem.moveEntity(
            this.player.id,
            exec.dx,
            exec.dy,
        );
        this.updatePlayerVisibility();
        exec.remainingSteps -= 1;

        if (exec.remainingSteps <= 0) {
            finishDashSafely();
            return;
        }

        this.turnScheduler.schedulePendingAction(
            this.player.id,
            eventTime + payload.stepTicks,
            0,
            payload,
        );
    }

    resolveChargeStep(eventTime, payload) {
        const exec = this.activeSkillExecution;
        const finishCharge = (nextTurnAt = eventTime) => {
            this.activeSkillExecution = null;
            this.turnScheduler.scheduleActor(this.player.id, nextTurnAt);
        };

        // Player stun interrupts Charge cleanly.
        if (
            this.player.stunnedUntilTime &&
            eventTime < this.player.stunnedUntilTime
        ) {
            this.log("log.chargeInterrupted", {}, { category: "combat", worldTime: eventTime });
            finishCharge(this.player.stunnedUntilTime);
            return;
        }

        const str =
            this.statResolver.getEffectiveAttributes(this.player).strength ?? 0;
        const exp = this.player.getComponent(ExperienceComponent);
        const wallBoost = exp?.hasSkill("crushing_impact") ? 1.5 : 1;
        const playerPos = this.player.getComponent(PositionComponent);
        this.recordPlayerCombatActivity(eventTime);

        const slamAgainstWall = (target) => {
            const wallRaw = Math.round(
                (8 + Math.floor(str * 2.5)) * wallBoost,
            );
            const wallHit = this.applySkillHitToEnemy(target, wallRaw, eventTime);
            if (!wallHit.defeated && target.active) {
                target.stunnedUntilTime = eventTime + 100;
                this.log(
                    "log.chargeWallSlam",
                    { target: wallHit.targetName, damage: wallHit.damage },
                    { category: "combat", worldTime: eventTime },
                );
            }
            finishCharge(eventTime);
        };

        if (exec.phase === "approach") {
            const nextX = playerPos.x + exec.dx;
            const nextY = playerPos.y + exec.dy;

            if (!this.isTileWalkableTerrain(nextX, nextY, playerPos.z)) {
                finishCharge(eventTime);
                return;
            }

            const occupantIds = this.activeContext.spatialIndex.getEntitiesAt(
                nextX,
                nextY,
                playerPos.z,
            );
            if (occupantIds.length > 0) {
                const candidate = this.entityManager.getEntity(occupantIds[0]);
                const candidateHealth = candidate?.getComponent(HealthComponent);
                if (
                    !candidate ||
                    !candidate.active ||
                    !candidate.hasComponent(EnemyComponent) ||
                    !candidateHealth?.isAlive
                ) {
                    finishCharge(eventTime);
                    return;
                }

                exec.targetId = candidate.id;
                const contactRaw = 2 + Math.floor(str * 0.8);
                const contactHit = this.applySkillHitToEnemy(
                    candidate,
                    contactRaw,
                    eventTime,
                );
                if (contactHit.defeated) {
                    finishCharge(eventTime);
                    return;
                }
                this.log(
                    "log.chargeContact",
                    { target: contactHit.targetName, damage: contactHit.damage },
                    { category: "combat", worldTime: eventTime },
                );

                // Target becomes stunned from first push until 100 ticks after wall impact.
                candidate.stunnedUntilTime = eventTime + 100000;

                const candPos = candidate.getComponent(PositionComponent);
                const pushX = candPos.x + exec.dx;
                const pushY = candPos.y + exec.dy;
                if (!this.isTileWalkableAndEmpty(pushX, pushY, candPos.z)) {
                    slamAgainstWall(candidate);
                    return;
                }

                this.activeContext.movementSystem.moveEntity(
                    candidate.id,
                    exec.dx,
                    exec.dy,
                );
                this.activeContext.movementSystem.moveEntity(
                    this.player.id,
                    exec.dx,
                    exec.dy,
                );
                this.updatePlayerVisibility();
                exec.phase = "push";
                this.turnScheduler.schedulePendingAction(
                    this.player.id,
                    eventTime + payload.stepTicks,
                    0,
                    payload,
                );
                return;
            }

            this.activeContext.movementSystem.moveEntity(
                this.player.id,
                exec.dx,
                exec.dy,
            );
            this.updatePlayerVisibility();
            this.turnScheduler.schedulePendingAction(
                this.player.id,
                eventTime + payload.stepTicks,
                0,
                payload,
            );
            return;
        }

        // Phase: pushing enemy ahead toward the wall.
        const target = this.entityManager.getEntity(exec.targetId);
        const targetHealth = target?.getComponent(HealthComponent);
        const targetPos = target?.getComponent(PositionComponent);
        if (!target || !target.active || !targetHealth?.isAlive || !targetPos) {
            finishCharge(eventTime);
            return;
        }

        const pushX = targetPos.x + exec.dx;
        const pushY = targetPos.y + exec.dy;
        if (!this.isTileWalkableAndEmpty(pushX, pushY, targetPos.z)) {
            slamAgainstWall(target);
            return;
        }

        this.activeContext.movementSystem.moveEntity(
            target.id,
            exec.dx,
            exec.dy,
        );
        this.activeContext.movementSystem.moveEntity(
            this.player.id,
            exec.dx,
            exec.dy,
        );
        this.updatePlayerVisibility();
        this.turnScheduler.schedulePendingAction(
            this.player.id,
            eventTime + payload.stepTicks,
            0,
            payload,
        );
    }

    /** Schedules the player's next turn (or delayed windup) via `ActionTimingResolver`. */
    schedulePlayerRecovery(actionResult) {
        this.runStats.turnsTaken += 1;
        const timing = this.timingResolver.resolve(this.player, actionResult);
        const now = this.simulationClock.worldTime;

        if (timing.executionTime > 0) {
            const resolveAt = now + timing.executionTime;
            const nextTurnAt = resolveAt + timing.recoveryTime;
            this.turnScheduler.schedulePendingAction(
                this.player.id,
                resolveAt,
                timing.recoveryTime,
                actionResult.pendingPayload ?? null,
            );

            return {
                accepted: true,
                targetTime: nextTurnAt,
                slowRecommended: true,
            };
        }

        const targetTime = now + timing.recoveryTime;
        this.turnScheduler.scheduleActor(this.player.id, targetTime);

        return {
            accepted: true,
            targetTime,
            slowRecommended: this.hasVisibleEnemies(),
        };
    }

    /** Synchronous step helper (for tests and instant-turn execution). */
    completePreparedAction(prepared) {
        if (!prepared?.accepted) return false;

        let safety = 0;
        while (this.isPlayerAlive() && !this.isWaitingForPlayerInput()) {
            if (safety++ > 10000) {
                throw new Error("Turn scheduler exceeded step safety limit.");
            }

            const target = Math.max(
                this.simulationClock.worldTime,
                prepared.targetTime,
            );
            const outcome = this.advanceClockTo(target);
            if (outcome.playerDefeated || outcome.reachedPlayerTurn) {
                break;
            }
            if (this.simulationClock.worldTime >= target) {
                // Ensure next turn tick if enemies pushed tie-breaks past target.
                const nextPlayer = this.turnScheduler.getNextPlayerTime(
                    this.player.id,
                );
                if (nextPlayer === null || nextPlayer <= target) break;
                prepared = { ...prepared, targetTime: nextPlayer };
            }
        }

        return true;
    }

    /** Executes a player movement/attack step and resolves all intervening turns. */
    movePlayer(dx, dy) {
        return this.completePreparedAction(this.prepareMovePlayer(dx, dy));
    }

    /** Executes a player door open/close action and resolves intervening turns. */
    executeDoorAction(actionId, dx, dy) {
        return this.completePreparedAction(
            this.prepareDoorAction(actionId, dx, dy),
        );
    }

    /** Spends one turn waiting in place and resolves intervening turns. */
    waitTurn() {
        return this.completePreparedAction(this.prepareWaitTurn());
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

        const groundItemsHere = this.getGroundItemsAt(
            playerPosition.x,
            playerPosition.y,
            playerPosition.z,
        );
        const canPickup = groundItemsHere.length > 0;

        const exp = this.player.getComponent(ExperienceComponent);
        const resources = this.player.getComponent(ResourcePoolComponent);

        return {
            canOpenDoor: openDoorDirections.length > 0,
            canCloseDoor: closeDoorDirections.length > 0,
            openDoorDirections,
            closeDoorDirections,
            canDescend,
            canAscend,
            canPickup,
            groundItemsHere,
            hasDash: Boolean(exp?.hasSkill("dash")),
            canDash: Boolean(exp?.hasSkill("dash") && resources?.hasStamina(10)),
            hasBullRush: Boolean(exp?.hasSkill("bull_rush")),
            canBullRush: Boolean(
                exp?.hasSkill("bull_rush") && resources?.hasStamina(25),
            ),
        };
    }

    /**
     * Finds an unoccupied walkable tile adjacent to `center` on `level` for an
     * enemy following the player across stairs.
     */
    findFollowerArrivalTile(level, center) {
        const world = level.world;
        const z = center.z ?? 0;

        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;

                const x = center.x + dx;
                const y = center.y + dy;
                if (!world.isInBounds(x, y, z)) continue;

                const terrain = this.terrainRegistry.get(
                    world.getTerrain(x, y, z),
                );
                if (!terrain?.movement?.walkable) continue;

                if (level.spatialIndex.getEntitiesAt(x, y, z).length === 0) {
                    return { x, y, z };
                }
            }
        }

        return null;
    }

    /**
     * Moves the player across reciprocal stairs immediately (`0` ticks).
     * Adjacent enemies on the departed floor follow onto open tiles near the
     * arrival staircase without attacking first, and revisited floors catch up
     * ongoing processes only.
     */
    changeFloor(direction) {
        if (!this.isWaitingForPlayerInput()) return false;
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

        const currentWorldTime = this.simulationClock.worldTime;
        const departedLevel = this.activeLevel;
        departedLevel.lastWorldTime = currentWorldTime;

        // Collect adjacent enemies on the departed floor before removing the player.
        const followers = departedLevel.spatialIndex
            .getEntitiesWith(PositionComponent, EnemyComponent)
            .filter((enemy) => {
                const pos = enemy.getComponent(PositionComponent);
                if (pos.z !== playerPosition.z) return false;
                const dist = Math.max(
                    Math.abs(pos.x - playerPosition.x),
                    Math.abs(pos.y - playerPosition.y),
                );
                return dist === 1;
            })
            .sort((a, b) => a.id - b.id);

        departedLevel.spatialIndex.removeEntity(this.player.id);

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
        this.runStats.deepestLevel = Math.max(
            this.runStats.deepestLevel,
            destinationDepth,
        );

        // Catch up ONLY ongoing processes on revisited inactive floors.
        if (
            this.activeLevel.lastWorldTime !== undefined &&
            this.activeLevel.lastWorldTime < currentWorldTime
        ) {
            this.activeContext.processSystem.update({
                worldTime: currentWorldTime,
            });
            this.cleanupDefeatedFloorEnemies();

            const floorEnemyIds = this.activeContext.spatialIndex
                .getEntitiesWith(PositionComponent, EnemyComponent)
                .map((enemy) => enemy.id);
            this.turnScheduler.alignActorsToTime(
                floorEnemyIds,
                currentWorldTime,
            );
        }

        this.activeLevel.lastWorldTime = currentWorldTime;
        this.populateFloorHumanoidGear(this.activeLevel);
        this.scheduleFloorEnemies(this.activeLevel, currentWorldTime);

        // Move adjacent followers to open tiles near the arrival stairs without attacking.
        for (const follower of followers) {
            const arrivalTile = this.findFollowerArrivalTile(
                this.activeLevel,
                arrivalPosition,
            );
            if (!arrivalTile) break;

            departedLevel.spatialIndex.removeEntity(follower.id);
            departedLevel.context?.enemyAISystem?.lastKnownPlayerPositions?.delete(
                follower.id,
            );

            const followerPos = follower.getComponent(PositionComponent);
            followerPos.x = arrivalTile.x;
            followerPos.y = arrivalTile.y;
            followerPos.z = arrivalTile.z;

            this.activeLevel.spatialIndex.addEntity(follower);
            this.activeContext.enemyAISystem.lastKnownPlayerPositions.set(
                follower.id,
                {
                    x: arrivalPosition.x,
                    y: arrivalPosition.y,
                    z: arrivalPosition.z ?? 0,
                },
            );

            const followerTiming = this.timingResolver.resolve(follower, {
                actionCost: 100,
                executionDelay: 0,
            });
            this.turnScheduler.scheduleActor(
                follower.id,
                currentWorldTime + followerTiming.normalInterval,
            );
        }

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

    /** Updates the current floor's explored tiles using active LOS and returns visible tile keys. */
    updatePlayerVisibility() {
        const playerPosition = this.player.getComponent(PositionComponent);
        const visibleTiles = this.activeContext.perceptionSystem.getVisibleTiles(
            playerPosition,
            PLAYER_VISION_RANGE,
        );

        for (const key of visibleTiles) {
            this.activeLevel.exploredTiles.add(key);
        }

        return visibleTiles;
    }

    /** Returns the total number of unique explored tiles across all visited floors. */
    getTotalExploredTiles() {
        let total = 0;
        for (const level of this.dungeonLevelManager.levels.values()) {
            total += level.exploredTiles.size;
        }
        return total;
    }

    /** Returns a snapshot of run metadata and statistics for the end-of-run summary. */
    getRunSummary() {
        this.updatePlayerVisibility();
        const exp = this.player.getComponent(ExperienceComponent)?.getSummary();

        return {
            worldSeed: this.worldSeed,
            outcome: this.isPlayerAlive() ? "ongoing" : "defeated",
            causeOfDeath: this.isPlayerAlive()
                ? null
                : this.runStats.causeOfDeath || this.t("death.unknown"),
            lastWorldTime: this.simulationClock.worldTime,
            currentLevel: this.dungeonInfo.level,
            deepestLevel: this.runStats.deepestLevel,
            finalLevel: exp?.level ?? 1,
            totalXpEarned: exp?.totalXpEarned ?? 0,
            turnsTaken: this.runStats.turnsTaken,
            enemiesDefeated: this.runStats.enemiesDefeated,
            damageDealt: this.runStats.damageDealt,
            damageTaken: this.runStats.damageTaken,
            doorsOpened: this.runStats.doorsOpened,
            tilesExplored: this.getTotalExploredTiles(),
            characterConfig: { ...this.characterConfig },
        };
    }

    /**
     * Computes current line-of-sight, updates explored-tile memory, and returns
     * all state required to render the dungeon, minimap, and HUD.
     */
    getRenderSnapshot() {
        const playerPosition = this.player.getComponent(PositionComponent);
        const health = this.player.getComponent(HealthComponent);
        const experience = this.player
            .getComponent(ExperienceComponent)
            ?.getSummary();
        const resources = this.player
            .getComponent(ResourcePoolComponent)
            ?.getSummary();
        const attributes = this.statResolver.getEffectiveAttributes(this.player);
        const visibleTiles = this.updatePlayerVisibility();
        const groundItems = this.getAllGroundItemMarkers();
        const groundItemsHere = this.getGroundItemsAt(
            playerPosition.x,
            playerPosition.y,
            playerPosition.z,
        );
        const inventory =
            this.player.getComponent(InventoryComponent)?.getItems() ?? [];
        const equipment =
            this.player.getComponent(EquipmentComponent)?.getSlots() ?? [];
        const combatStats = this.statResolver.getDerivedCombatStats(this.player);
        const carriedWeight =
            Math.round(
                this.equipmentSystem.getTotalCarriedWeight(this.player) * 10,
            ) / 10;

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
            groundItems,
            groundItemsHere,
            visibleTiles,
            exploredTiles: this.activeLevel.exploredTiles,
            revealAll: this.devState.revealAll,
            health,
            resources,
            experience,
            attributes,
            combatStats,
            inventory,
            equipment,
            carriedWeight,
            carryCapacity: combatStats.carryCapacity,
            dungeonInfo: this.dungeonInfo,
            worldTime: this.simulationClock.worldTime,
        };
    }
}
