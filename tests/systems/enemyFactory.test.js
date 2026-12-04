import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { EnemyArchetypeRegistry } from "../../src/systems/enemyArchetypeRegistry.js";
import { EnemyFactory } from "../../src/systems/enemyFactory.js";

import { PositionComponent } from "../../src/components/positionComponent.js";
import { IdentityComponent } from "../../src/components/identityComponent.js";
import { HealthComponent } from "../../src/components/healthComponent.js";
import { SpeedComponent } from "../../src/components/speedComponent.js";
import { ActionPointComponent } from "../../src/components/actionPointComponent.js";
import { CombatStatsComponent } from "../../src/components/combatStatsComponent.js";
import { EnemyComponent } from "../../src/components/enemyComponent.js";
import { MovementComponent } from "../../src/components/movementComponent.js";

const caveRat = {
    id: "cave_rat",
    name: "Cave Rat",
    description: "A small underground rodent.",
    glyph: "r",
    maxHealth: 6,
    speed: 1.2,
    damageDice: { count: 1, sides: 3, bonus: 0 },
    behaviorId: "aggressive",
    tags: ["animal", "small"],
};

function createFactory() {
    const entityManager = new EntityManager();
    const registry = new EnemyArchetypeRegistry([caveRat]);
    const factory = new EnemyFactory(entityManager, registry);

    return { entityManager, registry, factory };
}

test("EnemyFactory creates an entity", () => {
    const { entityManager, factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);

    assert.ok(enemy);
    assert.equal(entityManager.getEntity(enemy.id), enemy);
});

test("Created enemy has the archetype name", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);

    assert.equal(enemy.name, "Cave Rat");
});

test("Created enemy has a PositionComponent", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);
    const position = enemy.getComponent(PositionComponent);

    assert.equal(position.x, 5);
    assert.equal(position.y, 8);
    assert.equal(position.z, 0);
});

test("Created enemy supports a custom z coordinate", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8, 2);

    assert.equal(enemy.getComponent(PositionComponent).z, 2);
});

test("Created enemy has an IdentityComponent", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);
    const identity = enemy.getComponent(IdentityComponent);

    assert.equal(identity.name, "Cave Rat");
    assert.equal(identity.description, caveRat.description);
    assert.deepEqual(identity.tags, ["animal", "small"]);
});

test("Created enemy starts at full health", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);
    const health = enemy.getComponent(HealthComponent);

    assert.equal(health.current, 6);
    assert.equal(health.maximum, 6);
    assert.equal(health.isAlive, true);
});

test("Created enemy has the archetype's base speed", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);

    assert.equal(enemy.getComponent(SpeedComponent).getBaseSpeed(), 1.2);
});

test("Created enemy has default maximum AP", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);

    assert.equal(
        enemy.getComponent(ActionPointComponent).getBaseMaximum(),
        100,
    );
});

test("Created enemy has the archetype's damage dice", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);

    assert.deepEqual(enemy.getComponent(CombatStatsComponent).getDamageDice(), {
        count: 1,
        sides: 3,
        bonus: 0,
    });
});

test("Created enemy has an EnemyComponent", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 8);

    assert.equal(
        enemy.getComponent(EnemyComponent).getArchetypeId(),
        "cave_rat",
    );
});

test("Factory can create multiple independent enemies", () => {
    const { entityManager, factory } = createFactory();

    const first = factory.createEnemy("cave_rat", 5, 8);
    const second = factory.createEnemy("cave_rat", 10, 12);

    assert.notEqual(first.id, second.id);
    assert.notEqual(first, second);
    assert.equal(entityManager.getAllEntities().length, 2);
});

test("Created enemies have independent components", () => {
    const { factory } = createFactory();

    const first = factory.createEnemy("cave_rat", 5, 8);
    const second = factory.createEnemy("cave_rat", 10, 12);

    first.getComponent(HealthComponent).current = 1;

    assert.equal(second.getComponent(HealthComponent).current, 6);
});

test("Factory rejects unknown archetypes", () => {
    const { entityManager, factory } = createFactory();

    assert.throws(
        () => factory.createEnemy("unknown", 5, 8),
        /Unknown enemy archetype/,
    );

    assert.equal(entityManager.getAllEntities().length, 0);
});

test("Factory rejects invalid coordinates without creating an entity", () => {
    const { entityManager, factory } = createFactory();

    assert.throws(
        () => factory.createEnemy("cave_rat", 1.5, 8),
        /x must be an integer/,
    );

    assert.equal(entityManager.getAllEntities().length, 0);
});

test("Factory rejects invalid archetype IDs", () => {
    const { factory } = createFactory();

    assert.throws(() => factory.createEnemy("", 5, 8), TypeError);
});

test("Factory rejects an invalid EntityManager", () => {
    assert.throws(
        () => new EnemyFactory({}, new EnemyArchetypeRegistry()),
        TypeError,
    );
});

test("Factory rejects an invalid archetype registry", () => {
    assert.throws(() => new EnemyFactory(new EntityManager(), {}), TypeError);
});

test("Created enemies have a MovementComponent", () => {
    const { factory } = createFactory();

    const enemy = factory.createEnemy("cave_rat", 5, 5);

    const movement = enemy.getComponent(MovementComponent);

    assert.ok(movement);
    assert.equal(movement.canUseMode("walk"), true);
});
