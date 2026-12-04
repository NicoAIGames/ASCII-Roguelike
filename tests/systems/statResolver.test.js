import test from "node:test";
import assert from "node:assert/strict";

import { Entity } from "../../src/ecs/entity.js";
import { StatModifierComponent } from "../../src/components/statModifierComponent.js";
import { StatResolver } from "../../src/systems/statResolver.js";

import { SpeedComponent } from "../../src/components/speedComponent.js";
import { ActionPointComponent } from "../../src/components/actionPointComponent.js";

import { Component } from "../../src/ecs/component.js";

function createEntity(modifiers = null) {
    const entity = new Entity(1, "Test Entity");

    if (modifiers) {
        entity.addComponent(new StatModifierComponent(modifiers));
    }

    return entity;
}

const resolver = new StatResolver();

test("StatResolver returns the base value without modifiers", () => {
    const entity = createEntity();

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 1);
});

test("StatResolver applies additive modifiers", () => {
    const entity = createEntity([
        { id: "bonus", stat: "speed", mode: "add", value: 0.5 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 1.5);
});

test("StatResolver applies multiplicative modifiers", () => {
    const entity = createEntity([
        { id: "bonus", stat: "speed", mode: "multiply", value: 2 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 2);
});

test("StatResolver applies additive modifiers before multiplicative modifiers", () => {
    const entity = createEntity([
        { id: "add", stat: "speed", mode: "add", value: 0.1 },
        { id: "multiply", stat: "speed", mode: "multiply", value: 1.2 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 1.32);
});

test("StatResolver combines multiple additive modifiers", () => {
    const entity = createEntity([
        { id: "add1", stat: "speed", mode: "add", value: 0.2 },
        { id: "add2", stat: "speed", mode: "add", value: 0.3 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 1.5);
});

test("StatResolver combines multiple multiplicative modifiers", () => {
    const entity = createEntity([
        { id: "multiply1", stat: "speed", mode: "multiply", value: 2 },
        { id: "multiply2", stat: "speed", mode: "multiply", value: 0.5 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 1);
});

test("StatResolver ignores modifiers belonging to other stats", () => {
    const entity = createEntity([
        { id: "speed", stat: "speed", mode: "multiply", value: 2 },
        { id: "ap", stat: "maximumAP", mode: "add", value: 50 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 2);
});

test("StatResolver supports fractional values", () => {
    const entity = createEntity([
        { id: "bonus", stat: "speed", mode: "multiply", value: 0.5 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1.5), 0.75);
});

test("StatResolver supports negative additive modifiers", () => {
    const entity = createEntity([
        { id: "penalty", stat: "speed", mode: "add", value: -0.25 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 0.75);
});

test("StatResolver supports zero multiplicative modifiers", () => {
    const entity = createEntity([
        { id: "immobilized", stat: "speed", mode: "multiply", value: 0 },
    ]);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 0);
});

test("StatResolver recalculates after a modifier is removed", () => {
    const entity = createEntity([
        { id: "bonus", stat: "speed", mode: "multiply", value: 2 },
    ]);

    const component = entity.getComponent(StatModifierComponent);

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 2);

    component.removeModifier("bonus");

    assert.equal(resolver.getEffectiveValue(entity, "speed", 1), 1);
});

test("StatResolver does not modify the base value", () => {
    const entity = createEntity([
        { id: "bonus", stat: "speed", mode: "multiply", value: 2 },
    ]);

    const baseSpeed = 1;

    resolver.getEffectiveValue(entity, "speed", baseSpeed);

    assert.equal(baseSpeed, 1);
});

test("StatResolver rejects invalid entities", () => {
    assert.throws(() => resolver.getEffectiveValue(null, "speed", 1), /entity/);
});

test("StatResolver rejects invalid stat names", () => {
    const entity = createEntity();

    assert.throws(() => resolver.getEffectiveValue(entity, "", 1), /Stat/);
});

test("StatResolver rejects non-finite base values", () => {
    const entity = createEntity();

    assert.throws(
        () => resolver.getEffectiveValue(entity, "speed", Infinity),
        /finite/,
    );
});

test("StatResolver retrieves effective speed directly from an entity", () => {
    const entity = createEntity([
        { id: "bonus", stat: "speed", mode: "multiply", value: 2 },
    ]);

    entity.addComponent(new SpeedComponent(1.5));

    assert.equal(resolver.getEffectiveStat(entity, "speed"), 3);
});

test("StatResolver retrieves effective maximum AP directly from an entity", () => {
    const entity = createEntity([
        { id: "bonus", stat: "maximumAP", mode: "add", value: 25 },
    ]);

    entity.addComponent(new ActionPointComponent(100));

    assert.equal(resolver.getEffectiveStat(entity, "maximumAP"), 125);
});

test("StatResolver retrieves unmodified base stats", () => {
    const entity = createEntity();

    entity.addComponent(new SpeedComponent(1.5));
    entity.addComponent(new ActionPointComponent(125));

    assert.equal(resolver.getEffectiveStat(entity, "speed"), 1.5);
    assert.equal(resolver.getEffectiveStat(entity, "maximumAP"), 125);
});

test("StatResolver rejects unknown registered stats", () => {
    const entity = createEntity();

    assert.throws(
        () => resolver.getEffectiveStat(entity, "strength"),
        /Unknown stat/,
    );
});

test("StatResolver rejects entities missing the required component", () => {
    const entity = createEntity();

    assert.throws(
        () => resolver.getEffectiveStat(entity, "speed"),
        /missing the component/,
    );
});

test("StatResolver supports registering additional stats", () => {
    class StrengthComponent extends Component {
        constructor() {
            super();
            this.baseStrength = 10;
        }
    }

    const entity = createEntity([
        { id: "bonus", stat: "strength", mode: "add", value: 5 },
    ]);

    entity.addComponent(new StrengthComponent());

    resolver.registerStat("strength", StrengthComponent, "baseStrength");

    assert.equal(resolver.getEffectiveStat(entity, "strength"), 15);
});
