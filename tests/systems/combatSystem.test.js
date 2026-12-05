import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";

import { PositionComponent } from "../../src/components/positionComponent.js";
import { HealthComponent } from "../../src/components/healthComponent.js";
import { CombatStatsComponent } from "../../src/components/combatStatsComponent.js";
import { AttributeComponent } from "../../src/components/attributeComponent.js";
import { StatModifierComponent } from "../../src/components/statModifierComponent.js";

import { CombatSystem } from "../../src/systems/combatSystem.js";

import { EnemyComponent } from "../../src/components/enemyComponent.js";

function createCombatSetup(random = () => 0) {
    const entityManager = new EntityManager();
    const world = new GridWorld(10, 10);
    const spatialIndex = new SpatialIndex(world);

    const attacker = entityManager.createEntity("Attacker");

    attacker.addComponent(new PositionComponent(2, 2));
    attacker.addComponent(
        new CombatStatsComponent({
            damageDice: { count: 1, sides: 4, bonus: 0 },
        }),
    );

    const target = entityManager.createEntity("Target");

    target.addComponent(new PositionComponent(3, 2));
    target.addComponent(new HealthComponent(10, 10));
    target.addComponent(new EnemyComponent("test_enemy"));

    spatialIndex.addEntity(attacker);
    spatialIndex.addEntity(target);

    const combatSystem = new CombatSystem({
        entityManager,
        spatialIndex,
        random,
    });

    return {
        entityManager,
        spatialIndex,
        attacker,
        target,
        combatSystem,
    };
}

test("attacks deal damage using the attacker's damage dice", () => {
    const setup = createCombatSetup(() => 0);

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );

    assert.equal(result.success, true);
    assert.deepEqual(result.rolls, [1]);
    assert.equal(result.damage, 1);
    assert.equal(setup.target.getComponent(HealthComponent).current, 9);
});

test("damage includes the attacker's dice bonus", () => {
    const setup = createCombatSetup(() => 0);

    setup.attacker.getComponent(CombatStatsComponent).setDamageDice({
        count: 1,
        sides: 4,
        bonus: 3,
    });

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );

    assert.equal(result.damage, 4);
});

test("damageMultiplier scales enemy attack raw damage proportionally", () => {
    const setup = createCombatSetup(() => 0);
    setup.attacker.getComponent(CombatStatsComponent).damageMultiplier = 3.5;
    setup.target.getComponent(HealthComponent).current = 10;

    // Roll 1 * 3.5 -> Math.round(3.5) = 4 raw damage.
    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );
    assert.equal(result.rawDamage, 4);
});

test("damage cannot reduce health below zero", () => {
    const setup = createCombatSetup(() => 0);

    setup.attacker.getComponent(CombatStatsComponent).setDamageDice({
        count: 1,
        sides: 4,
        bonus: 20,
    });

    setup.target.getComponent(HealthComponent).current = 2;

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );

    assert.equal(result.damage, 2);
    assert.equal(result.remainingHealth, 0);
    assert.equal(result.targetDestroyed, true);
});

test("defeated targets are removed from the entity manager and spatial index", () => {
    const setup = createCombatSetup(() => 0);

    setup.target.getComponent(HealthComponent).current = 1;

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );

    assert.equal(result.targetDestroyed, true);
    assert.equal(setup.entityManager.getEntity(setup.target.id), undefined);
    assert.deepEqual(setup.spatialIndex.getEntitiesAt(3, 2, 0), []);
});

test("attacks cannot target entities outside melee range", () => {
    const setup = createCombatSetup();

    setup.target.getComponent(PositionComponent).x = 5;

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );

    assert.equal(result.success, false);
    assert.equal(result.reason, "out_of_range");
    assert.equal(setup.target.getComponent(HealthComponent).current, 10);
});

test("attacks cannot target dead entities", () => {
    const setup = createCombatSetup();

    setup.target.getComponent(HealthComponent).current = 0;

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );

    assert.equal(result.success, false);
    assert.equal(result.reason, "target_already_dead");
});

test("attacks cannot target the attacker itself", () => {
    const setup = createCombatSetup();

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.attacker.id,
    );

    assert.equal(result.success, false);
    assert.equal(result.reason, "cannot_attack_self");
});

test("invalid random values are rejected", () => {
    const setup = createCombatSetup(() => 1);

    assert.throws(
        () => setup.combatSystem.attack(setup.attacker.id, setup.target.id),
        RangeError,
    );
});

test("To-Hit vs Evasion causes misses and spends no damage", () => {
    const setup = createCombatSetup(() => 0.9);
    setup.attacker.addComponent(new AttributeComponent({ dexterity: 1 }));
    setup.target.addComponent(new AttributeComponent({ dexterity: 4 }));

    const result = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );

    assert.equal(result.success, true);
    assert.equal(result.hit, false);
    assert.equal(result.damage, 0);
    assert.equal(setup.target.getComponent(HealthComponent).current, 10);
});

test("Percentage and Flat Armor mitigate damage down to minDamageOnHit (1 default, 0 with skill)", () => {
    const setup = createCombatSetup(() => 0);
    setup.attacker.addComponent(new AttributeComponent({ strength: 5 }));
    setup.attacker.getComponent(CombatStatsComponent).setDamageDice({
        count: 1,
        sides: 4,
        bonus: 4,
    });
    // Raw damage with random=0: 1 + 4 (dice bonus) + 5 (STR) = 10.
    // 50% armor => 5, minus 3 flat armor => 2 damage.
    setup.target.addComponent(
        new CombatStatsComponent({
            flatArmor: 3,
            percentArmor: 50,
        }),
    );

    const hitResult = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );
    assert.equal(hitResult.hit, true);
    assert.equal(hitResult.rawDamage, 10);
    assert.equal(hitResult.damage, 2);

    // Increasing flat armor above remaining damage still deals 1 chip damage by default.
    setup.target.getComponent(CombatStatsComponent).flatArmor = 20;
    const chipResult = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );
    assert.equal(chipResult.damage, 1);

    // Negative minDamageOnHit modifier (future defensive skill) lowers floor to 0.
    setup.target.addComponent(
        new StatModifierComponent([
            { id: "iron_skin", stat: "minDamageOnHit", mode: "add", value: -1 },
        ]),
    );
    const blockedResult = setup.combatSystem.attack(
        setup.attacker.id,
        setup.target.id,
    );
    assert.equal(blockedResult.damage, 0);
});

test("Willpower gives a chance to negate instant-death effects or survive at 1 HP", () => {
    const setup = createCombatSetup(() => 0.1);
    setup.target.addComponent(new AttributeComponent({ willpower: 25 })); // 42.5% resist -> 0.1 resists, 0.1 < 0.5 => resisted cleanly
    const resisted = setup.combatSystem.applyInstantDeath(
        setup.attacker.id,
        setup.target.id,
    );
    assert.equal(resisted.prevented, true);
    assert.equal(resisted.outcome, "resisted");
    assert.equal(setup.target.getComponent(HealthComponent).current, 10);

    // High second roll leaves target at 1 HP instead of dying.
    let call = 0;
    setup.combatSystem.random = () => {
        call += 1;
        return call === 1 ? 0.1 : 0.8;
    };
    const survived = setup.combatSystem.applyInstantDeath(
        setup.attacker.id,
        setup.target.id,
    );
    assert.equal(survived.prevented, true);
    assert.equal(survived.outcome, "survived_at_one");
    assert.equal(setup.target.getComponent(HealthComponent).current, 1);
});
