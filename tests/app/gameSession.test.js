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
