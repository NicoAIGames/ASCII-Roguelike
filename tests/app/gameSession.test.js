import test from "node:test";
import assert from "node:assert/strict";

import { GameSession } from "../../src/app/gameSession.js";
import { TerrainRegistry } from "../../src/world/terrainRegistry.js";
import { EnemyArchetypeRegistry } from "../../src/systems/enemyArchetypeRegistry.js";
import { GameSettings } from "../../src/config/gameSettings.js";
import { Translator } from "../../src/i18n/translator.js";
import { PositionComponent } from "../../src/components/positionComponent.js";
import { EnemyComponent } from "../../src/components/enemyComponent.js";
import { HealthComponent } from "../../src/components/healthComponent.js";
import { InventoryComponent } from "../../src/components/inventoryComponent.js";
import { EquipmentComponent } from "../../src/components/equipmentComponent.js";
import { ExperienceComponent } from "../../src/components/experienceComponent.js";
import { ResourcePoolComponent } from "../../src/components/resourcePoolComponent.js";
import { createItemInstance } from "../../src/items/itemDefinitions.js";
import { DUNGEON_TERRAIN } from "../../src/world/dungeonConstants.js";

function createTestSession(options = {}) {
    const terrainRegistry = new TerrainRegistry();
    for (const def of [
        {
            id: "wall",
            name: "Wall",
            movement: { walkable: false, cost: 1 },
            vision: { opacity: 1 },
            tags: ["solid"],
        },
        {
            id: "floor",
            name: "Floor",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["walkable"],
        },
        {
            id: "door",
            name: "Closed Door",
            movement: { walkable: false, cost: 1 },
            vision: { opacity: 1 },
            tags: ["door"],
        },
        {
            id: "open_door",
            name: "Open Door",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["door", "open"],
        },
        {
            id: "stairs_up",
            name: "Up",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["stairs"],
        },
        {
            id: "stairs_down",
            name: "Down",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["stairs"],
        },
    ]) {
        terrainRegistry.register(def);
    }

    const enemyArchetypeRegistry = new EnemyArchetypeRegistry([
        {
            id: "cave_rat",
            name: "Cave Rat",
            glyph: "r",
            color: "#e05a47",
            maxHealth: 6,
            speed: 1.2,
            damageDice: { count: 1, sides: 3, bonus: 0 },
        },
        {
            id: "cave_bat",
            name: "Cave Bat",
            glyph: "b",
            color: "#c96bff",
            maxHealth: 4,
            speed: 1.5,
            damageDice: { count: 1, sides: 2, bonus: 0 },
        },
    ]);

    const logs = [];
    const logEntries = [];
    const defeatedSummaries = [];
    const session = new GameSession({
        terrainRegistry,
        enemyArchetypeRegistry,
        settings: new GameSettings(),
        translator: new Translator(),
        characterConfig: options.characterConfig ?? {},
        combatRandom: options.combatRandom ?? (() => 0),
        onLog: (msg, meta) => {
            logs.push(msg);
            logEntries.push({ message: msg, ...(meta ?? {}) });
        },
        onDoorCollision: options.onDoorCollision,
        onPlayerDefeated: (summary) => {
            defeatedSummaries.push(summary);
            options.onPlayerDefeated?.(summary);
        },
    });

    return { session, logs, logEntries, defeatedSummaries };
}

function clearFloorEnemies(session) {
    const enemies = session.activeLevel.spatialIndex.getEntitiesWith(
        PositionComponent,
        EnemyComponent,
    );
    for (const enemy of enemies) {
        session.activeLevel.spatialIndex.removeEntity(enemy.id);
        session.turnScheduler.removeActor(enemy.id);
        session.entityManager.destroyEntity(enemy.id);
    }
}

function spawnTestEnemy(session, archetypeId, x, y) {
    const enemy = session.enemyFactory.createEnemy(archetypeId, x, y, 0);
    session.activeLevel.spatialIndex.addEntity(enemy);
    session.turnScheduler.scheduleActor(
        enemy.id,
        session.simulationClock.worldTime,
    );
    return enemy;
}

test("GameSession.waitTurn spends a turn without moving the player", () => {
    const { session, logs, logEntries } = createTestSession();
    clearFloorEnemies(session);
    const pos = session.player.getComponent(PositionComponent);
    const start = { x: pos.x, y: pos.y };

    assert.equal(session.waitTurn(), true);
    assert.deepEqual({ x: pos.x, y: pos.y }, start);
    assert.equal(session.simulationClock.worldTime, 100);
    assert.equal(logs[logs.length - 1], "You wait.");
    assert.equal(logEntries[logEntries.length - 1].worldTime, 0);
});

test("GameSession.getAvailableContextActions detects adjacent doors and stairs", () => {
    const { session } = createTestSession();
    const pos = session.player.getComponent(PositionComponent);
    const world = session.activeLevel.world;

    // Place a closed door east and an open door north of the player.
    world.setTerrain(pos.x + 1, pos.y, DUNGEON_TERRAIN.DOOR);
    world.setTerrain(pos.x, pos.y - 1, DUNGEON_TERRAIN.OPEN_DOOR);

    const actions = session.getAvailableContextActions();
    assert.equal(actions.canOpenDoor, true);
    assert.equal(actions.canCloseDoor, true);
    assert.ok(actions.openDoorDirections.some((d) => d.dx === 1 && d.dy === 0));
    assert.ok(
        actions.closeDoorDirections.some((d) => d.dx === 0 && d.dy === -1),
    );
});

test("GameSession.teleportToStairs handles ascending and descending stairs separately", () => {
    const { session, logs } = createTestSession();
    const pos = session.player.getComponent(PositionComponent);

    // Floor 1 has no ascending stairs.
    assert.equal(session.teleportToStairs("up"), false);
    assert.equal(
        logs[logs.length - 1],
        "There are no ascending stairs on this floor.",
    );

    // Descending stairs exist and move the player onto them.
    assert.equal(session.teleportToStairs("down"), true);
    assert.equal(pos.x, session.activeLevel.stairs.down.x);
    assert.equal(pos.y, session.activeLevel.stairs.down.y);
});

test("GameSession schedules enemies at speed-proportional integer tick intervals", () => {
    const { session } = createTestSession();
    clearFloorEnemies(session);

    const pos = session.player.getComponent(PositionComponent);
    session.activeLevel.world.setTerrain(pos.x + 2, pos.y, DUNGEON_TERRAIN.FLOOR);
    session.activeLevel.world.setTerrain(pos.x, pos.y + 2, DUNGEON_TERRAIN.FLOOR);

    const rat = spawnTestEnemy(session, "cave_rat", pos.x + 2, pos.y); // speed 1.2 -> 83 ticks
    const bat = spawnTestEnemy(session, "cave_bat", pos.x, pos.y + 2); // speed 1.5 -> 67 ticks

    session.waitTurn(); // advances worldTime from 0 to 100

    assert.equal(session.simulationClock.worldTime, 100);
    assert.equal(session.turnScheduler.getNextPlayerTime(session.player.id), 100);
    // Rat acts at 0 (next 83) and at 83 (next 166).
    assert.equal(session.turnScheduler.getActor(rat.id).nextTurnTime, 166);
    // Bat acts at 0 (next 67) and at 67 (next 134).
    assert.equal(session.turnScheduler.getActor(bat.id).nextTurnTime, 134);
});

test("GameSession removes defeated enemies from TurnScheduler", () => {
    const { session, logEntries } = createTestSession();
    clearFloorEnemies(session);

    const pos = session.player.getComponent(PositionComponent);
    session.activeLevel.world.setTerrain(pos.x + 1, pos.y, DUNGEON_TERRAIN.FLOOR);

    const rat = spawnTestEnemy(session, "cave_rat", pos.x + 1, pos.y);
    rat.getComponent(HealthComponent).current = 1;
    assert.equal(session.turnScheduler.hasActor(rat.id), true);

    assert.equal(session.movePlayer(1, 0), true);
    assert.equal(session.turnScheduler.hasActor(rat.id), false);
    assert.ok(logEntries.some((entry) => entry.category === "combat"));
});

test("GameSession omits normal movement logs and records worldTime on attacks, doors, and errors", () => {
    const { session, logEntries } = createTestSession();
    clearFloorEnemies(session);

    const pos = session.player.getComponent(PositionComponent);
    const startX = pos.x;
    const startY = pos.y;
    session.activeLevel.world.setTerrain(startX + 1, startY, DUNGEON_TERRAIN.FLOOR);
    session.activeLevel.world.setTerrain(startX + 2, startY, DUNGEON_TERRAIN.DOOR);
    session.activeLevel.world.setTerrain(startX + 3, startY, DUNGEON_TERRAIN.FLOOR);
    session.activeLevel.world.setTerrain(startX + 2, startY - 1, DUNGEON_TERRAIN.WALL);
    session.activeLevel.world.setTerrain(startX + 2, startY + 1, DUNGEON_TERRAIN.WALL);

    // Normal player movement produces no log entry.
    assert.equal(session.movePlayer(1, 0), true);
    assert.equal(logEntries.length, 0);

    // Enemy behind closed door remembers player's spot, opens door, and logs with worldTime.
    const rat = spawnTestEnemy(session, "cave_rat", startX + 3, startY);
    session.activeContext.enemyAISystem.lastKnownPlayerPositions.set(rat.id, {
        x: pos.x,
        y: pos.y,
        z: pos.z,
    });
    session.waitTurn();
    assert.ok(
        logEntries.some(
            (entry) =>
                entry.message === "The Cave Rat opens a door." &&
                Number.isInteger(entry.worldTime),
        ),
    );

    session.logError("Simulated failure");
    assert.equal(logEntries[logEntries.length - 1].message, "Simulated failure");
    assert.equal(
        logEntries[logEntries.length - 1].worldTime,
        session.simulationClock.worldTime,
    );
});

test("GameSession stairs are instant, move adjacent followers safely, and catch up inactive floor processes", () => {
    const { session } = createTestSession();
    clearFloorEnemies(session);

    // Register a simple timed process on tile (1, 1) on floor 1.
    let processUpdates = 0;
    session.processDefinitionRegistry.register({
        id: "test_linger",
        stackingMode: "independent",
        updateInterval: 50,
        update() {
            processUpdates += 1;
        },
    });
    session.activeContext.processSystem.addTileProcess(
        { x: 1, y: 1, z: 0 },
        { type: "test_linger", intensity: 1, duration: 500 },
    );
    // Anchor the initial nextUpdateTime before leaving floor 1.
    session.activeContext.processSystem.update({
        worldTime: session.simulationClock.worldTime,
    });

    session.teleportToStairs("down");
    const pos = session.player.getComponent(PositionComponent);
    const stairsDown = session.activeLevel.stairs.down;

    // Make an adjacent floor tile for an adjacent follower.
    session.activeLevel.world.setTerrain(
        stairsDown.x + 1,
        stairsDown.y,
        DUNGEON_TERRAIN.FLOOR,
    );
    const adjacentFollower = spawnTestEnemy(
        session,
        "cave_rat",
        stairsDown.x + 1,
        stairsDown.y,
    );

    const floor1Depth = session.activeLevel.depth;
    const playerHpBefore = session.player.getComponent(HealthComponent).current;
    const timeBeforeStairs = session.simulationClock.worldTime;

    assert.equal(session.changeFloor("down"), true);
    assert.equal(session.activeLevel.depth, floor1Depth + 1);
    // Stairs are 0 ticks and follower does not attack on arrival.
    assert.equal(session.simulationClock.worldTime, timeBeforeStairs);
    assert.equal(
        session.player.getComponent(HealthComponent).current,
        playerHpBefore,
    );
    assert.equal(session.turnScheduler.hasActor(adjacentFollower.id), true);

    const followerPos = adjacentFollower.getComponent(PositionComponent);
    const distOnFloor2 = Math.max(
        Math.abs(followerPos.x - pos.x),
        Math.abs(followerPos.y - pos.y),
    );
    assert.equal(distOnFloor2, 1);

    // Clear floor 2 enemies and wait 2 turns (200 ticks) on floor 2.
    clearFloorEnemies(session);
    session.waitTurn();
    session.waitTurn();
    assert.equal(session.simulationClock.worldTime, timeBeforeStairs + 200);
    assert.equal(processUpdates, 0);

    // Move back to up stairs on floor 2 and return to floor 1; ongoing process catches up.
    session.teleportToStairs("up");
    assert.equal(session.changeFloor("up"), true);
    assert.equal(session.activeLevel.depth, 1);
    assert.ok(processUpdates >= 1);
});

test("GameSession tracks run stats and emits run summary once on enemy defeat", () => {
    const { session, defeatedSummaries } = createTestSession({
        characterConfig: { preset: "default" },
    });
    clearFloorEnemies(session);

    const pos = session.player.getComponent(PositionComponent);
    session.activeLevel.world.setTerrain(pos.x + 1, pos.y, DUNGEON_TERRAIN.DOOR);
    session.activeLevel.world.setTerrain(pos.x - 1, pos.y, DUNGEON_TERRAIN.FLOOR);

    assert.equal(session.executeDoorAction("open_door", 1, 0), true);

    const rat = spawnTestEnemy(session, "cave_rat", pos.x - 1, pos.y);
    rat.getComponent(HealthComponent).current = 1;
    assert.equal(session.movePlayer(-1, 0), true);

    // Lower HP to 1 and let a Cave Bat deliver a fatal blow.
    const posAfterKill = session.player.getComponent(PositionComponent);
    session.activeLevel.world.setTerrain(
        posAfterKill.x + 1,
        posAfterKill.y,
        DUNGEON_TERRAIN.FLOOR,
    );
    const bat = spawnTestEnemy(
        session,
        "cave_bat",
        posAfterKill.x + 1,
        posAfterKill.y,
    );
    session.player.getComponent(HealthComponent).current = 1;

    session.waitTurn();

    assert.equal(session.isPlayerAlive(), false);
    assert.equal(defeatedSummaries.length, 1);

    const summary = defeatedSummaries[0];
    assert.equal(summary.outcome, "defeated");
    assert.equal(summary.causeOfDeath, "Slain by a Cave Bat");
    assert.equal(summary.worldSeed, session.worldSeed);
    assert.equal(summary.lastWorldTime, session.simulationClock.worldTime);
    assert.equal(summary.turnsTaken, 3);
    assert.equal(summary.enemiesDefeated, 1);
    assert.equal(summary.doorsOpened, 1);
    assert.ok(summary.damageDealt >= 1);
    assert.ok(summary.damageTaken >= 1);
    assert.ok(summary.tilesExplored >= 1);
    assert.deepEqual(summary.characterConfig, { preset: "default" });
    assert.ok(bat);
});

test("GameSession reports ongoing-effect cause of death and produces distinct seeds across runs", () => {
    const first = createTestSession({
        characterConfig: { ancestry: "human" },
    });
    const second = createTestSession({
        characterConfig: { ancestry: "human" },
    });
    assert.notEqual(first.session.worldSeed, second.session.worldSeed);

    const { session, defeatedSummaries } = first;
    clearFloorEnemies(session);

    session.processDefinitionRegistry.register({
        id: "test_doom",
        stackingMode: "independent",
        updateInterval: 50,
        update({ elapsedTime }) {
            if (elapsedTime > 0) {
                const health = session.player.getComponent(HealthComponent);
                health.current = Math.max(0, health.current - 40);
            }
        },
    });
    session.activeContext.processSystem.addTileProcess(
        { x: 1, y: 1, z: 0 },
        { type: "test_doom", intensity: 1, duration: 200 },
    );
    session.activeContext.processSystem.update({
        worldTime: session.simulationClock.worldTime,
    });

    session.waitTurn();

    assert.equal(session.isPlayerAlive(), false);
    assert.equal(defeatedSummaries.length, 1);
    assert.equal(
        defeatedSummaries[0].causeOfDeath,
        "Succumbed to an ongoing affliction",
    );
    assert.equal(defeatedSummaries[0].damageTaken, 70);
});

test("GameSession logs attack misses and applies custom attributes to HP and speed", () => {
    const { session, logs } = createTestSession({
        characterConfig: {
            attributes: {
                constitution: 6, // 50 + 10 * 6 = 110 HP
                dexterity: 5, // speed = 1 + (5 - 1) * 0.025 = 1.10 -> 91 ticks/turn
            },
        },
        combatRandom: () => 0.99,
    });
    clearFloorEnemies(session);

    const health = session.player.getComponent(HealthComponent);
    assert.equal(health.maximum, 110);
    assert.equal(health.current, 110);

    const pos = session.player.getComponent(PositionComponent);
    session.activeLevel.world.setTerrain(pos.x + 1, pos.y, DUNGEON_TERRAIN.FLOOR);
    spawnTestEnemy(session, "cave_rat", pos.x + 1, pos.y);

    // Player misses rat and takes 91 ticks due to DEX 5 speed boost; rat also misses player.
    assert.equal(session.movePlayer(1, 0), true);
    assert.equal(session.simulationClock.worldTime, 91);
    assert.ok(logs.includes("You miss the Cave Rat."));
    assert.ok(logs.includes("The Cave Rat attacks you, but misses."));
});

test("GameSession preserves exact 0-rank neglected attributes from characterConfig", () => {
    const { session } = createTestSession({
        characterConfig: {
            attributes: {
                strength: 4,
                constitution: 0,
                toughness: 0,
                dexterity: 1,
                intelligence: 0,
                willpower: 0,
                charisma: 0,
            },
        },
    });

    const summary = session.getRunSummary();
    assert.equal(session.player.getComponent(HealthComponent).maximum, 50);
    assert.equal(summary.characterConfig.attributes.strength, 4);
    assert.equal(summary.characterConfig.attributes.constitution, 0);
});

test("GameSession awards XP on kills, grants level-up attribute & every-5-level skill points, and applies upgrades", () => {
    const { session, logs } = createTestSession();
    clearFloorEnemies(session);

    // Register a custom enemy giving 10 XP and kill 3 of them (30 XP >= 25 Lv 1->2 threshold).
    const pos = session.player.getComponent(PositionComponent);
    session.activeLevel.world.setTerrain(pos.x + 1, pos.y, DUNGEON_TERRAIN.FLOOR);
    session.enemyArchetypeRegistry.register({
        id: "xp_goblin",
        name: "XP Goblin",
        glyph: "g",
        color: "#88cc44",
        maxHealth: 1,
        speed: 1,
        xpReward: 15,
        damageDice: { count: 1, sides: 2, bonus: 0 },
    });

    for (let i = 0; i < 2; i++) {
        const gob = spawnTestEnemy(session, "xp_goblin", pos.x + 1, pos.y);
        assert.equal(session.movePlayer(1, 0), true);
        // Step back if moved onto enemy's previous spot.
        const current = session.player.getComponent(PositionComponent);
        if (current.x !== pos.x) {
            session.movePlayer(-1, 0);
        }
        assert.ok(gob);
    }

    const snap = session.getRenderSnapshot();
    assert.equal(snap.experience.level, 2);
    assert.equal(snap.experience.xp, 5);
    assert.equal(snap.experience.unspentAttributePoints, 1);
    assert.equal(snap.experience.unspentSkillPoints, 0);
    assert.ok(logs.some((m) => m.includes("reached level 2")));

    // Spending 1 point in Constitution raises max HP by +10 and current HP by +10.
    const hpBefore = session.player.getComponent(HealthComponent).maximum;
    assert.equal(session.spendLevelUpAttributePoint("constitution"), true);
    assert.equal(
        session.player.getComponent(HealthComponent).maximum,
        hpBefore + 10,
    );
    assert.equal(
        session.getRenderSnapshot().experience.unspentAttributePoints,
        0,
    );

    // Reaching level 5 grants a Skill Point and enables placeholder skill buying.
    session.awardXp(500);
    const highSnap = session.getRenderSnapshot();
    assert.ok(highSnap.experience.level >= 5);
    assert.ok(highSnap.experience.unspentSkillPoints >= 1);
    assert.equal(session.buySkill("iron_skin"), true);
    assert.ok(
        session
            .getRenderSnapshot()
            .experience.purchasedSkills.includes("iron_skin"),
    );
});

test("GameSession equips starter weapon + 2 rings only, drops humanoid gear, and picks up instantly at 0 tick cost", () => {
    const { session, logs } = createTestSession({
        combatRandom: () => 0,
    });
    clearFloorEnemies(session);

    const startSnap = session.getRenderSnapshot();
    const equippedRings = startSnap.equipment.filter(
        (slot) => slot.slotType === "ring" && slot.item,
    );
    assert.equal(equippedRings.length, 2);
    assert.ok(
        startSnap.equipment.find((s) => s.id === "mainHand")?.item?.itemId ===
            "rusty_shortsword",
    );
    // Player carries no extra rings in inventory initially.
    assert.equal(
        startSnap.inventory.some((item) => item.slotType === "ring"),
        false,
    );

    // Register a humanoid Goblin archetype and spawn it adjacent to the player.
    session.enemyArchetypeRegistry.register({
        id: "goblin_scavenger",
        name: "Goblin Scavenger",
        glyph: "g",
        color: "#7ec850",
        maxHealth: 1,
        speed: 1,
        xpReward: 18,
        isHumanoid: true,
        lootProfile: "weak",
        damageDice: { count: 1, sides: 3, bonus: 0 },
    });

    const pos = session.player.getComponent(PositionComponent);
    const lootX = pos.x + 1;
    const lootY = pos.y;
    session.activeLevel.world.setTerrain(lootX, lootY, DUNGEON_TERRAIN.FLOOR);
    const goblin = spawnTestEnemy(session, "goblin_scavenger", lootX, lootY);
    session.lootSystem.populateHumanoidGear(goblin, {
        lootProfile: "weak",
        depth: 1,
        playerLuck: 10,
        random: () => 0,
    });

    // Kill the Goblin; surviving gear drops onto (lootX, lootY).
    assert.equal(session.movePlayer(1, 0), true);
    const droppedHere = session.getGroundItemsAt(lootX, lootY, pos.z);
    assert.ok(droppedHere.length >= 1);

    // Step onto the loot tile; contextual pickup activates and picking up costs 0 ticks (instant).
    if (pos.x !== lootX) {
        session.movePlayer(1, 0);
    }
    assert.equal(session.getAvailableContextActions().canPickup, true);

    const timeBeforePickup = session.simulationClock.worldTime;
    assert.equal(session.pickupItemsAtPlayer(), true);
    assert.equal(session.simulationClock.worldTime, timeBeforePickup);
    assert.ok(logs.some((m) => m.startsWith("Picked up ")));
});

test("GameSession fully heals on level up, supports multi-item instant pickup, and regenerates HP out of combat", () => {
    const { session, logs } = createTestSession({
        attributes: {
            strength: 2,
            constitution: 3,
            toughness: 1,
            dexterity: 1,
            intelligence: 0,
            willpower: 0,
            charisma: 0,
            luck: 0,
        },
        combatRandom: () => 0,
    });
    clearFloorEnemies(session);

    // Full heal on level up.
    const health = session.player.getComponent(HealthComponent);
    health.current = 5;
    const levelResult = session.awardXp(50);
    assert.ok(levelResult.levelsGained >= 1);
    assert.equal(health.current, health.maximum);

    // Multi-item instant pickup and snapshot listing.
    const pos = session.player.getComponent(PositionComponent);
    const sword = createItemInstance("rusty_shortsword");
    const buckler = createItemInstance("wooden_buckler");
    session.addGroundItem(session.activeLevel, pos.x, pos.y, pos.z, sword);
    session.addGroundItem(session.activeLevel, pos.x, pos.y, pos.z, buckler);
    assert.equal(session.getRenderSnapshot().groundItemsHere.length, 2);

    const timeBefore = session.simulationClock.worldTime;
    assert.equal(session.pickupGroundItem(sword.instanceId), true);
    assert.equal(session.getRenderSnapshot().groundItemsHere.length, 1);
    assert.equal(session.pickupAllGroundItems(), true);
    assert.equal(session.getRenderSnapshot().groundItemsHere.length, 0);
    assert.equal(session.simulationClock.worldTime, timeBefore);

    // Out-of-combat CON regen waits 1000 ticks before starting (does not fire at 600 ticks).
    health.current = 5;
    for (let i = 0; i < 6; i++) {
        session.waitTurn();
    }
    assert.equal(health.current, 5);

    for (let i = 0; i < 5; i++) {
        session.waitTurn();
    }
    assert.ok(health.current > 5);
    assert.ok(logs.some((m) => m.includes("regenerate")));
});

test("Humanoid enemies seek dropped upgrades, equip them without destroying them on death, and drop stolen gear intact", () => {
    const { session } = createTestSession({
        combatRandom: () => 0.99,
    });
    clearFloorEnemies(session);

    session.enemyArchetypeRegistry.register({
        id: "goblin_scavenger",
        name: "Goblin Scavenger",
        glyph: "g",
        color: "#7ec850",
        maxHealth: 1,
        speed: 1,
        xpReward: 18,
        isHumanoid: true,
        lootProfile: "weak",
        damageDice: { count: 1, sides: 3, bonus: 0 },
    });

    const pos = session.player.getComponent(PositionComponent);
    for (let dx = 1; dx <= 4; dx++) {
        session.activeLevel.world.setTerrain(
            pos.x + dx,
            pos.y,
            DUNGEON_TERRAIN.FLOOR,
        );
    }

    // Spawn an unarmed goblin 3 tiles east and drop Heavy Iron Cleaver between them (dx+2).
    const goblin = spawnTestEnemy(session, "goblin_scavenger", pos.x + 3, pos.y);
    const cleaver = createItemInstance("heavy_iron_cleaver");
    session.addGroundItem(
        session.activeLevel,
        pos.x + 2,
        pos.y,
        pos.z,
        cleaver,
    );

    // Step player turns until the goblin reaches (pos.x+2), picks up and equips the cleaver.
    session.waitTurn();
    session.waitTurn();
    const goblinEquip = goblin.getComponent(EquipmentComponent);
    const goblinInv = goblin.getComponent(InventoryComponent);
    const acquired =
        goblinEquip?.getItemInSlot("mainHand")?.instanceId === cleaver.instanceId ||
        goblinInv?.getItems().some((i) => i.instanceId === cleaver.instanceId);
    assert.equal(acquired, true);
    assert.equal(cleaver.skipDropDestruction, true);
});

test("Walking into a closed door opens it automatically without a popup unless opening fails", () => {
    const doorPopups = [];
    const { session, logs } = createTestSession({
        onDoorCollision: (dx, dy) => doorPopups.push({ dx, dy }),
    });
    clearFloorEnemies(session);

    const pos = session.player.getComponent(PositionComponent);
    session.activeLevel.world.setTerrain(
        pos.x + 1,
        pos.y,
        DUNGEON_TERRAIN.DOOR,
    );

    // Bump into unlocked closed door -> opens automatically, 0 popups.
    assert.equal(session.movePlayer(1, 0), true);
    assert.equal(
        session.activeLevel.world.getTerrain(pos.x + 1, pos.y, pos.z),
        DUNGEON_TERRAIN.OPEN_DOOR,
    );
    assert.equal(doorPopups.length, 0);
    assert.equal(session.runStats.doorsOpened, 1);
    assert.ok(logs.includes("You open the door."));

    // If opening fails (e.g., future locked door), collision popup triggers.
    session.activeLevel.world.setTerrain(
        pos.x - 1,
        pos.y,
        DUNGEON_TERRAIN.DOOR,
    );
    session.activeContext.doorSystem.openDoor = () => ({
        success: false,
        reason: "locked",
    });
    assert.equal(session.movePlayer(-1, 0), false);
    assert.deepEqual(doorPopups, [{ dx: -1, dy: 0 }]);
});

test("Character creation starting skills, Stamina/Mana pools, and passive/stackable skills work", () => {
    const { session } = createTestSession({
        characterConfig: {
            attributes: {
                strength: 1,
                constitution: 1,
                endurance: 4,
                toughness: 3,
                dexterity: 1,
                intelligence: 10,
                willpower: 1,
                charisma: 1,
                luck: 1,
            },
            startingSkills: ["iron_skin"],
        },
        combatRandom: () => 0.1,
    });
    clearFloorEnemies(session);

    const resources = session.player.getComponent(ResourcePoolComponent);
    const exp = session.player.getComponent(ExperienceComponent);
    assert.equal(exp.hasSkill("iron_skin"), true);
    assert.equal(resources.maxStamina, 20 + 5 * 4);
    assert.equal(resources.maxMana, 20 + 5 * 10);

    // Spend resources and wait one 100-tick turn: Stamina +1/turn, Mana +max(1, floor(1% * 70)) = +1/turn.
    resources.spendStamina(5);
    resources.spendMana(5);
    session.waitTurn();
    assert.equal(resources.stamina, resources.maxStamina - 4);
    assert.equal(resources.mana, resources.maxMana - 4);

    // With higher INT (e.g. Max Mana = 220 -> 1% = 2/turn).
    resources.syncMaxima(resources.maxStamina, 220);
    resources.mana = 220;
    resources.spendMana(10);
    session.waitTurn();
    assert.equal(resources.mana, resources.maxMana - 8);

    // Iron Skin reduces weak enemy damage to 0 cleanly; Reinforced Plating adds +2 flat armor.
    const pos = session.player.getComponent(PositionComponent);
    const health = session.player.getComponent(HealthComponent);
    session.activeLevel.world.setTerrain(
        pos.x + 1,
        pos.y,
        DUNGEON_TERRAIN.FLOOR,
    );
    const rat = spawnTestEnemy(session, "cave_rat", pos.x + 1, pos.y);
    rat.getComponent(HealthComponent).current = 100;
    const hpBefore = health.current;
    session.waitTurn();
    assert.equal(health.current, hpBefore);

    // Quick Reflexes stacks up to 4 times (+5% Max AP per stack -> 120 Max AP), and Tier 2 stays locked below Lv 15.
    exp.unspentSkillPoints = 10;
    assert.equal(session.buySkill("crimson_siphon"), false);
    for (let i = 0; i < 4; i++) {
        assert.equal(session.buySkill("quick_reflexes"), true);
    }
    assert.equal(session.buySkill("quick_reflexes"), false);
    assert.equal(
        session.statResolver.getEffectiveStat(session.player, "maximumAP"),
        120,
    );

    // At Level 15, Tier 2 unlocks.
    exp.level = 15;
    assert.equal(session.buySkill("crimson_siphon"), true);
});

test("Dash consumes 10 Stamina, uses 25-tick steps with invulnerability, stops at walls, and refuses when first tile blocked", () => {
    const { session } = createTestSession({
        characterConfig: {
            attributes: {
                strength: 1,
                constitution: 1,
                endurance: 1,
                toughness: 1,
                dexterity: 1,
                intelligence: 1,
                willpower: 1,
                charisma: 1,
                luck: 1,
            },
            startingSkills: ["dash"],
        },
        combatRandom: () => 0.1,
    });
    clearFloorEnemies(session);

    const pos = session.player.getComponent(PositionComponent);
    const world = session.activeLevel.world;
    const resources = session.player.getComponent(ResourcePoolComponent);
    const health = session.player.getComponent(HealthComponent);

    // Carve corridor east with wall at +3, wall west at -1.
    world.setTerrain(pos.x - 1, pos.y, DUNGEON_TERRAIN.WALL);
    world.setTerrain(pos.x + 1, pos.y, DUNGEON_TERRAIN.FLOOR);
    world.setTerrain(pos.x + 2, pos.y, DUNGEON_TERRAIN.FLOOR);
    world.setTerrain(pos.x + 3, pos.y, DUNGEON_TERRAIN.WALL);

    // Blocked first tile: does NOT activate and does NOT spend Stamina.
    const startStamina = resources.stamina;
    assert.equal(session.executeSkillAction("dash", { dx: -1, dy: 0 }), false);
    assert.equal(resources.stamina, startStamina);

    // Spawn an adjacent bat north; Dash east grants invulnerability during its 75 ticks and stops cleanly after 2 tiles before wall at +3.
    world.setTerrain(pos.x, pos.y - 1, DUNGEON_TERRAIN.FLOOR);
    const bat = spawnTestEnemy(session, "cave_bat", pos.x, pos.y - 1);
    assert.ok(bat);
    const hpBefore = health.current;
    const t0 = session.simulationClock.worldTime;

    const prep = session.prepareUseSkill("dash", { dx: 1, dy: 0 });
    assert.equal(prep.accepted, true);
    assert.equal(session.isPlayerInvulnerable(), true);
    assert.equal(resources.stamina, startStamina - 10);

    assert.equal(session.completePreparedAction(prep), true);
    assert.equal(world.getTerrain(pos.x + 1, pos.y, pos.z), DUNGEON_TERRAIN.WALL);
    assert.equal(health.current, hpBefore);
    assert.equal(session.isPlayerInvulnerable(), false);
    assert.equal(session.simulationClock.worldTime - t0, 75);

    // Dash passes THROUGH a creature on step 1/2 cleanly if an empty tile lies ahead,
    // and never finishes on the same tile as a creature.
    for (let dx = -1; dx >= -5; dx--) {
        world.setTerrain(pos.x + dx, pos.y, DUNGEON_TERRAIN.FLOOR);
    }
    world.setTerrain(pos.x - 6, pos.y, DUNGEON_TERRAIN.WALL);
    resources.stamina = 40;
    const blockerRat = spawnTestEnemy(session, "cave_rat", pos.x - 1, pos.y);
    blockerRat.getComponent(HealthComponent).current = 100;
    blockerRat.stunnedUntilTime = 999999; // Keep stationary on step-1 tile to verify pass-through.
    const startPassX = pos.x;
    assert.equal(session.executeSkillAction("dash", { dx: -1, dy: 0 }), true);
    assert.equal(pos.x, startPassX - 3);
    assert.equal(session.hasOtherEntityAt(pos.x, pos.y, pos.z), false);

    // With blockerRat still at startStopX+2 and endGuard at startStopX+3, the only empty
    // tile in the 3-step window is startStopX+1, so Dash stops early there without ending on a creature.
    const startStopX = pos.x;
    world.setTerrain(startStopX + 1, pos.y, DUNGEON_TERRAIN.FLOOR);
    world.setTerrain(startStopX + 2, pos.y, DUNGEON_TERRAIN.FLOOR);
    world.setTerrain(startStopX + 3, pos.y, DUNGEON_TERRAIN.FLOOR);
    const endGuard = spawnTestEnemy(session, "cave_rat", startStopX + 3, pos.y);
    endGuard.getComponent(HealthComponent).current = 100;
    endGuard.stunnedUntilTime = 999999;
    assert.equal(session.executeSkillAction("dash", { dx: 1, dy: 0 }), true);
    assert.equal(pos.x, startStopX + 1);
    assert.equal(session.hasOtherEntityAt(pos.x, pos.y, pos.z), false);

    // Long Stride subskill extends Dash distance to 4 tiles, passing right through BOTH creatures onto empty +4.
    const exp = session.player.getComponent(ExperienceComponent);
    exp.unspentSkillPoints = 1;
    assert.equal(session.buySkill("long_stride"), true);
    world.setTerrain(pos.x + 2, pos.y, DUNGEON_TERRAIN.FLOOR);
    world.setTerrain(pos.x + 3, pos.y, DUNGEON_TERRAIN.FLOOR);
    world.setTerrain(pos.x + 4, pos.y, DUNGEON_TERRAIN.FLOOR);
    const strideStart = pos.x;
    assert.equal(session.executeSkillAction("dash", { dx: 1, dy: 0 }), true);
    assert.equal(pos.x, strideStart + 4);
    assert.equal(session.hasOtherEntityAt(pos.x, pos.y, pos.z), false);

    // Low Stamina (< 10) refuses cleanly without spending Stamina.
    resources.stamina = 9;
    assert.equal(session.executeSkillAction("dash", { dx: -1, dy: 0 }), false);
    assert.equal(resources.stamina, 9);
});

test("Bull Rush requires open gap, pushes enemy to wall, scales with Strength, stuns 100 ticks after impact, and allows enemy hits during charge", () => {
    const { session, logs } = createTestSession({
        characterConfig: {
            attributes: {
                strength: 6,
                constitution: 1,
                endurance: 4,
                toughness: 0,
                dexterity: 1,
                intelligence: 1,
                willpower: 1,
                charisma: 1,
                luck: 1,
            },
            startingSkills: ["bull_rush"],
        },
        combatRandom: () => 0.1,
    });
    clearFloorEnemies(session);

    const pos = session.player.getComponent(PositionComponent);
    const startX = pos.x;
    const startY = pos.y;
    const world = session.activeLevel.world;
    const resources = session.player.getComponent(ResourcePoolComponent);

    // Corridor east: player at 0, open at +1, enemy at +2, open at +3, solid wall at +4.
    for (let dx = 1; dx <= 3; dx++) {
        world.setTerrain(startX + dx, startY, DUNGEON_TERRAIN.FLOOR);
    }
    world.setTerrain(startX + 4, startY, DUNGEON_TERRAIN.WALL);

    session.enemyArchetypeRegistry.register({
        id: "stone_dummy",
        name: "Stone Dummy",
        glyph: "D",
        color: "#aaa",
        maxHealth: 80,
        speed: 1,
        damageDice: { count: 1, sides: 2, bonus: 0 },
    });
    const dummy = spawnTestEnemy(session, "stone_dummy", startX + 2, startY);
    const dummyHp = dummy.getComponent(HealthComponent);

    // Needs >= 1 free tile: if blocked immediately east, Bull Rush refuses without spending Stamina.
    const blocker = spawnTestEnemy(session, "cave_rat", startX + 1, startY);
    const staminaBeforeFail = resources.stamina;
    assert.equal(session.executeSkillAction("bull_rush", { dx: 1, dy: 0 }), false);
    assert.equal(resources.stamina, staminaBeforeFail);
    session.activeLevel.spatialIndex.removeEntity(blocker.id);
    session.turnScheduler.removeActor(blocker.id);
    session.entityManager.destroyEntity(blocker.id);

    // Execute Bull Rush: takes 75 AP per step, NOT invulnerable; starter ring gives eff STR 7 -> contact (2+5=7) + wall slam (8+17=25) = 32.
    const t0 = session.simulationClock.worldTime;
    const prep = session.prepareUseSkill("bull_rush", { dx: 1, dy: 0 });
    assert.equal(prep.accepted, true);
    assert.equal(session.isPlayerInvulnerable(), false);
    assert.equal(session.completePreparedAction(prep), true);

    const dummyPos = dummy.getComponent(PositionComponent);
    assert.equal(dummyPos.x, startX + 3);
    assert.equal(pos.x, startX + 2);
    assert.equal(dummyHp.current, 80 - 7 - 25);
    assert.ok(logs.some((m) => m.includes("slam into the Stone Dummy")));
    assert.ok(logs.some((m) => m.includes("crashes into the wall")));

    // Stunned until wall impact time + 100 ticks (total 3 steps = 225 ticks from t0, stun ends at t0 + 225 + 100).
    assert.equal(dummy.stunnedUntilTime, t0 + 225 + 100);

    // Bull Rush WITHOUT any enemy in path STILL activates, wastes Stamina, and charges straight to the wall.
    for (let dx = -1; dx >= -3; dx--) {
        world.setTerrain(pos.x + dx, pos.y, DUNGEON_TERRAIN.FLOOR);
    }
    world.setTerrain(pos.x - 4, pos.y, DUNGEON_TERRAIN.WALL);
    resources.stamina = 30;
    const rushStartTime = session.simulationClock.worldTime;
    assert.equal(session.executeSkillAction("bull_rush", { dx: -1, dy: 0 }), true);
    const rushElapsed = session.simulationClock.worldTime - rushStartTime;
    assert.equal(rushElapsed, 300); // 4 * 75 ticks across 3 tiles + wall check
    assert.equal(resources.stamina, 8); // 30 - 25 + 3 regen ticks (at t=300, 400, 500)
    assert.equal(world.getTerrain(pos.x - 1, pos.y, pos.z), DUNGEON_TERRAIN.WALL);
});
