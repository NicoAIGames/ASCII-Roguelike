import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { TerrainRegistry } from "../../src/world/terrainRegistry.js";

import { PositionComponent } from "../../src/components/positionComponent.js";
import { MovementComponent } from "../../src/components/movementComponent.js";
import { HealthComponent } from "../../src/components/healthComponent.js";
import { CombatStatsComponent } from "../../src/components/combatStatsComponent.js";
import { EnemyComponent } from "../../src/components/enemyComponent.js";

import { MovementSystem } from "../../src/systems/movementSystem.js";
import { CombatSystem } from "../../src/systems/combatSystem.js";
import { DoorSystem } from "../../src/systems/doorSystem.js";
import { EnemyAISystem } from "../../src/systems/enemyAISystem.js";
import { EnemyArchetypeRegistry } from "../../src/systems/enemyArchetypeRegistry.js";
import { PerceptionSystem } from "../../src/systems/perceptionSystem.js";

function createSetup({
    enemyX = 2,
    enemyY = 2,
    playerX = 5,
    playerY = 2,
    perceptionRange = 8,
} = {}) {
    const entityManager = new EntityManager();
    const world = new GridWorld(10, 10);
    const spatialIndex = new SpatialIndex(world);

    const terrainRegistry = new TerrainRegistry();

    terrainRegistry.register({
        id: "floor",
        name: "Floor",
        movement: {
            walkable: true,
            cost: 100,
        },
        vision: {
            opacity: 0,
        },
        tags: [],
    });

    terrainRegistry.register({
        id: "wall",
        name: "Wall",
        movement: {
            walkable: false,
            cost: 100,
        },
        vision: {
            opacity: 1,
        },
        tags: [],
    });

    terrainRegistry.register({
        id: "door",
        name: "Closed Door",
        movement: {
            walkable: false,
            cost: 100,
        },
        vision: {
            opacity: 1,
        },
        tags: ["door"],
    });

    terrainRegistry.register({
        id: "open_door",
        name: "Open Door",
        movement: {
            walkable: true,
            cost: 100,
        },
        vision: {
            opacity: 0,
        },
        tags: ["door"],
    });

    const archetypeRegistry = new EnemyArchetypeRegistry([
        {
            id: "test_enemy",
            name: "Test Enemy",
            glyph: "e",
            maxHealth: 10,
            speed: 1,
            damageDice: {
                count: 1,
                sides: 4,
                bonus: 0,
            },
            behaviorId: "aggressive",
            tags: [],
        },
    ]);

    const player = entityManager.createEntity("Player");
    player.addComponent(new PositionComponent(playerX, playerY));
    player.addComponent(new HealthComponent(20, 20));
    spatialIndex.addEntity(player);

    const enemy = entityManager.createEntity("Test Enemy");
    enemy.addComponent(new PositionComponent(enemyX, enemyY));
    enemy.addComponent(new MovementComponent());
    enemy.addComponent(new HealthComponent(10, 10));
    enemy.addComponent(
        new CombatStatsComponent({
            damageDice: {
                count: 1,
                sides: 4,
                bonus: 0,
            },
        }),
    );
    enemy.addComponent(new EnemyComponent("test_enemy"));
    spatialIndex.addEntity(enemy);

    const movementSystem = new MovementSystem({
        entityManager,
        spatialIndex,
        terrainRegistry,
    });

    const combatSystem = new CombatSystem({
        entityManager,
        spatialIndex,
        random: () => 0,
    });

    const doorSystem = new DoorSystem({
        entityManager,
        spatialIndex,
    });

    const perceptionSystem = new PerceptionSystem({
        spatialIndex,
        terrainRegistry,
    });

    const enemyAISystem = new EnemyAISystem({
        entityManager,
        spatialIndex,
        movementSystem,
        combatSystem,
        doorSystem,
        perceptionSystem,
        terrainRegistry,
        archetypeRegistry,
        perceptionRange,
    });

    return {
        world,
        player,
        enemy,
        enemyAISystem,
    };
}

test("aggressive enemies pursue the player", () => {
    const setup = createSetup();

    const results = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(results.length, 1);
    assert.equal(results[0].action, "move");

    const position = setup.enemy.getComponent(PositionComponent);

    assert.equal(position.x, 3);
    assert.equal(position.y, 2);
});

test("enemies attack when adjacent to the player", () => {
    const setup = createSetup({
        enemyX: 3,
        enemyY: 2,
        playerX: 2,
        playerY: 2,
    });

    const results = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(results.length, 1);
    assert.equal(results[0].action, "attack");
    assert.equal(results[0].success, true);

    assert.equal(setup.player.getComponent(HealthComponent).current, 19);
});

test("enemies outside perception range remain idle", () => {
    const setup = createSetup({
        enemyX: 1,
        enemyY: 1,
        playerX: 8,
        playerY: 8,
        perceptionRange: 3,
    });

    const results = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(results.length, 0);

    assert.equal(setup.enemy.getComponent(PositionComponent).x, 1);
});

test("enemies pursue around walls after previously seeing the player", () => {
    const setup = createSetup();

    // The enemy first sees the player and starts pursuing.
    const firstTurn = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(firstTurn[0].action, "move");

    // A wall now blocks the direct route and line of sight.
    setup.world.setTerrain(4, 2, "wall");

    const results = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(results.length, 1);
    assert.equal(results[0].action, "move");

    const position = setup.enemy.getComponent(PositionComponent);

    assert.notDeepEqual({ x: position.x, y: position.y }, { x: 4, y: 2 });
});

test("enemies do not act after the player is defeated", () => {
    const setup = createSetup({
        enemyX: 3,
        enemyY: 2,
        playerX: 2,
        playerY: 2,
    });

    setup.player.getComponent(HealthComponent).current = 0;

    const results = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.deepEqual(results, []);
});

test("enemies do not find paths diagonally through blocked corners", () => {
    const setup = createSetup({
        enemyX: 2,
        enemyY: 2,
        playerX: 4,
        playerY: 4,
    });

    setup.world.setTerrain(3, 2, "wall");
    setup.world.setTerrain(2, 3, "wall");

    const nextStep = setup.enemyAISystem.findNextStep(
        setup.enemy.getComponent(PositionComponent),
        { x: 4, y: 4, z: 0 },
        setup.player.id,
    );

    assert.notDeepEqual(nextStep, { x: 3, y: 3 });
});

test("enemies open closed doors when investigating the player's last known position", () => {
    const setup = createSetup();

    // Establish awareness.
    setup.enemyAISystem.takeTurns(setup.player.id);

    // The enemy has moved to (3, 2). Block its next step.
    setup.world.setTerrain(4, 2, "door");

    const results = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(results.length, 1);
    assert.equal(results[0].action, "open_door");
    assert.equal(results[0].success, true);

    assert.equal(setup.world.getTile(4, 2).terrainId, "open_door");

    const position = setup.enemy.getComponent(PositionComponent);

    assert.equal(position.x, 3);
    assert.equal(position.y, 2);
});

test("enemies move through a door on their next turn", () => {
    const setup = createSetup();

    setup.enemyAISystem.takeTurns(setup.player.id);

    setup.world.setTerrain(4, 2, "door");

    const openingTurn = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(openingTurn[0].action, "open_door");

    const movementTurn = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.equal(movementTurn[0].action, "move");

    const position = setup.enemy.getComponent(PositionComponent);

    assert.equal(position.x, 4);
    assert.equal(position.y, 2);
});

test("enemies do not pursue players they have never seen through closed doors", () => {
    const setup = createSetup();

    setup.world.setTerrain(3, 2, "door");

    const results = setup.enemyAISystem.takeTurns(setup.player.id);

    assert.deepEqual(results, []);

    assert.equal(setup.world.getTile(3, 2).terrainId, "door");

    const position = setup.enemy.getComponent(PositionComponent);

    assert.equal(position.x, 2);
    assert.equal(position.y, 2);
});
