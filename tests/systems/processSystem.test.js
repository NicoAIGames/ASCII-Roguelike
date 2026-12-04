import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { HealthComponent } from "../../src/components/healthComponent.js";
import { ProcessContainerComponent } from "../../src/components/processContainerComponent.js";
import { ProcessDefinitionRegistry } from "../../src/processes/processDefinitionRegistry.js";
import { registerStandardProcessDefinitions } from "../../src/processes/standardProcessDefinitions.js";
import { ProcessSystem } from "../../src/systems/processSystem.js";

function createSimulation() {
    const entityManager = new EntityManager();
    const registry = new ProcessDefinitionRegistry();

    registerStandardProcessDefinitions(registry);

    const processSystem = new ProcessSystem(entityManager, registry);

    return { entityManager, processSystem };
}

test("poison damages health over time", () => {
    const { entityManager, processSystem } = createSimulation();

    const entity = entityManager.createEntity("Victim");
    const health = new HealthComponent(100, 100);
    const processes = new ProcessContainerComponent();

    entity.addComponent(health);
    entity.addComponent(processes);

    processes.addProcess({
        type: "poison",
        intensity: 2,
        duration: 3,
    });

    processSystem.update({ worldTime: 0 });
    assert.equal(health.current, 100);

    processSystem.update({ worldTime: 1 });
    assert.equal(health.current, 98);

    processSystem.update({ worldTime: 2 });
    assert.equal(health.current, 96);

    processSystem.update({ worldTime: 3 });
    assert.equal(health.current, 94);
    assert.equal(processes.getProcesses("poison").length, 0);
});

test("independent poison applications deal separate damage", () => {
    const { entityManager, processSystem } = createSimulation();

    const entity = entityManager.createEntity("Victim");
    const health = new HealthComponent(100, 100);
    const processes = new ProcessContainerComponent();

    entity.addComponent(health);
    entity.addComponent(processes);

    processes.addProcess({
        type: "poison",
        intensity: 2,
        duration: 2,
    });

    processes.addProcess({
        type: "poison",
        intensity: 3,
        duration: 2,
    });

    processSystem.update({ worldTime: 0 });
    processSystem.update({ worldTime: 1 });

    assert.equal(health.current, 95);
    assert.equal(processes.getProcesses("poison").length, 2);
});

test("fire damage scales with intensity", () => {
    const { entityManager, processSystem } = createSimulation();

    const entity = entityManager.createEntity("Burning Target");
    const health = new HealthComponent(100, 100);
    const processes = new ProcessContainerComponent();

    entity.addComponent(health);
    entity.addComponent(processes);

    processes.addProcess({
        type: "fire",
        stackingMode: "intensity",
        intensity: 4,
        duration: 2,
    });

    processSystem.update({ worldTime: 0 });
    processSystem.update({ worldTime: 1 });

    assert.equal(health.current, 98);
});

test("process system catches up on missed scheduled updates", () => {
    const { entityManager, processSystem } = createSimulation();

    const entity = entityManager.createEntity("Victim");
    const health = new HealthComponent(100, 100);
    const processes = new ProcessContainerComponent();

    entity.addComponent(health);
    entity.addComponent(processes);

    processes.addProcess({
        type: "poison",
        intensity: 1,
        duration: 3,
    });

    processSystem.update({ worldTime: 0 });
    processSystem.update({ worldTime: 3 });

    assert.equal(health.current, 97);
    assert.equal(processes.getProcesses("poison").length, 0);
});

test("unknown process definitions produce an error", () => {
    const entityManager = new EntityManager();
    const registry = new ProcessDefinitionRegistry();
    const processSystem = new ProcessSystem(entityManager, registry);

    const entity = entityManager.createEntity("Unknown");
    entity.addComponent(new ProcessContainerComponent());

    entity.getComponent(ProcessContainerComponent).addProcess({
        type: "unknown_process",
    });

    assert.throws(
        () => processSystem.update({ worldTime: 0 }),
        /No process definition registered/,
    );
});
