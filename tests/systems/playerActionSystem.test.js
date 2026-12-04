import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { PlayerActionSystem } from "../../src/systems/playerActionSystem.js";

function createContext() {
    const entityManager = new EntityManager();
    const entity = entityManager.createEntity("Player");

    const actionSystem = new PlayerActionSystem({
        entityManager,
    });

    return {
        entityManager,
        entity,
        actionSystem,
    };
}

test("action system requires an entity manager", () => {
    assert.throws(() => new PlayerActionSystem({}), /EntityManager/);
});

test("registers and retrieves actions", () => {
    const { actionSystem } = createContext();

    actionSystem.registerAction("wait", () => ({
        success: true,
        actionCost: 100,
    }));

    assert.equal(actionSystem.hasAction("wait"), true);
});

test("rejects duplicate action IDs", () => {
    const { actionSystem } = createContext();

    const handler = () => ({
        success: true,
        actionCost: 100,
    });

    actionSystem.registerAction("wait", handler);

    assert.throws(
        () => actionSystem.registerAction("wait", handler),
        /already registered/,
    );
});

test("rejects invalid action registrations", () => {
    const { actionSystem } = createContext();

    assert.throws(
        () => actionSystem.registerAction("", () => ({})),
        /non-empty string/,
    );

    assert.throws(
        () => actionSystem.registerAction("wait", null),
        /must be a function/,
    );
});

test("executes a registered action", () => {
    const { entity, actionSystem } = createContext();

    actionSystem.registerAction("wait", () => ({
        success: true,
        actionCost: 100,
        message: "You wait.",
    }));

    const result = actionSystem.execute(entity.id, "wait");

    assert.equal(result.success, true);
    assert.equal(result.actionCost, 100);
    assert.equal(result.executionDelay, 0);
    assert.equal(result.message, "You wait.");
    assert.equal(result.actionId, "wait");
    assert.equal(result.entityId, entity.id);
});

test("passes the entity and parameters to the handler", () => {
    const { entity, actionSystem } = createContext();

    let receivedContext = null;

    actionSystem.registerAction("test", (context) => {
        receivedContext = context;

        return {
            success: true,
            actionCost: 50,
        };
    });

    const parameters = { direction: "north" };

    actionSystem.execute(entity.id, "test", parameters);

    assert.equal(receivedContext.entity, entity);
    assert.equal(receivedContext.entityManager, actionSystem.entityManager);
    assert.equal(receivedContext.parameters, parameters);
});

test("reports unknown actions", () => {
    const { entity, actionSystem } = createContext();

    const result = actionSystem.execute(entity.id, "unknown");

    assert.equal(result.success, false);
    assert.equal(result.reason, "unknown_action");
    assert.equal(result.actionCost, 0);
    assert.equal(result.executionDelay, 0);
});

test("reports missing entities", () => {
    const { actionSystem } = createContext();

    const result = actionSystem.execute(999, "wait");

    assert.equal(result.success, false);
    assert.equal(result.reason, "entity_not_found");
});

test("allows failed actions to consume time", () => {
    const { entity, actionSystem } = createContext();

    actionSystem.registerAction("failed_attempt", () => ({
        success: false,
        actionCost: 50,
        reason: "blocked",
    }));

    const result = actionSystem.execute(entity.id, "failed_attempt");

    assert.equal(result.success, false);
    assert.equal(result.actionCost, 50);
});

test("rejects invalid action handler results", () => {
    const { entity, actionSystem } = createContext();

    actionSystem.registerAction("invalid", () => ({
        success: true,
    }));

    assert.throws(
        () => actionSystem.execute(entity.id, "invalid"),
        /invalid result/,
    );
});

test("unregisters actions", () => {
    const { actionSystem } = createContext();

    actionSystem.registerAction("wait", () => ({
        success: true,
        actionCost: 100,
    }));

    assert.equal(actionSystem.unregisterAction("wait"), true);
    assert.equal(actionSystem.hasAction("wait"), false);
    assert.equal(actionSystem.unregisterAction("wait"), false);
});

test("rejects invalid action parameters", () => {
    const { entity, actionSystem } = createContext();

    const result = actionSystem.execute(entity.id, "wait", null);

    assert.equal(result.success, false);
    assert.equal(result.reason, "invalid_parameters");
});

test("supports custom execution delays", () => {
    const { entity, actionSystem } = createContext();

    actionSystem.registerAction("charged_spell", () => ({
        success: true,
        actionCost: 150,
        executionDelay: 0.5,
    }));

    const result = actionSystem.execute(entity.id, "charged_spell");

    assert.equal(result.actionCost, 150);
    assert.equal(result.executionDelay, 0.5);
});

test("rejects negative action costs", () => {
    const { entity, actionSystem } = createContext();

    actionSystem.registerAction("invalid", () => ({
        success: true,
        actionCost: -10,
    }));

    assert.throws(
        () => actionSystem.execute(entity.id, "invalid"),
        /invalid result/,
    );
});

test("rejects invalid execution delays", () => {
    const { entity, actionSystem } = createContext();

    actionSystem.registerAction("invalid", () => ({
        success: true,
        actionCost: 100,
        executionDelay: -1,
    }));

    assert.throws(
        () => actionSystem.execute(entity.id, "invalid"),
        /executionDelay/,
    );
});
