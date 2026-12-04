import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { MaterialComponent } from "../../src/components/materialComponent.js";
import { TemperatureComponent } from "../../src/components/temperatureComponent.js";
import { MaterialRegistry } from "../../src/materials/materialRegistry.js";
import { ThermalSystem } from "../../src/systems/thermalSystem.js";

import wood from "../../src/materials/definitions/wood.json" with { type: "json" };
import stone from "../../src/materials/definitions/stone.json" with { type: "json" };

function createThermalSimulation() {
    const registry = new MaterialRegistry();
    registry.register(wood);
    registry.register(stone);

    return {
        entityManager: new EntityManager(),
        thermalSystem: new ThermalSystem(registry),
    };
}

function createObject(entityManager, name, materialId, massKg, temperatureC) {
    const entity = entityManager.createEntity(name);

    entity.addComponent(
        new MaterialComponent([
            {
                id: "main",
                materialId,
                quantity: massKg,
                unit: "mass",
            },
        ]),
    );

    entity.addComponent(new TemperatureComponent(temperatureC));

    return entity;
}

test("applying heat increases temperature according to heat capacity", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const woodObject = createObject(entityManager, "Wood", "wood", 1, 20);

    const result = thermalSystem.applyEnergy(woodObject, 1700);

    assert.equal(result.temperatureChangeC, 1);
    assert.equal(result.finalTemperatureC, 21);
});

test("equal energy produces different temperature changes in different materials", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const woodObject = createObject(entityManager, "Wood", "wood", 1, 20);

    const stoneObject = createObject(entityManager, "Stone", "stone", 1, 20);

    thermalSystem.applyEnergy(woodObject, 800);
    thermalSystem.applyEnergy(stoneObject, 800);

    const woodTemperature =
        woodObject.getComponent(TemperatureComponent).celsius;

    const stoneTemperature =
        stoneObject.getComponent(TemperatureComponent).celsius;

    assert.ok(stoneTemperature > woodTemperature);
});

test("negative energy removes heat", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const object = createObject(entityManager, "Wood", "wood", 1, 30);

    thermalSystem.applyEnergy(object, -1700);

    assert.equal(object.getComponent(TemperatureComponent).celsius, 29);
});

test("heat transfers from hotter to colder objects", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const hot = createObject(entityManager, "Hot wood", "wood", 1, 100);

    const cold = createObject(entityManager, "Cold stone", "stone", 1, 20);

    const result = thermalSystem.transferHeat(hot, cold, 10, 1);

    assert.ok(result.energyTransferredJ > 0);
    assert.ok(hot.getComponent(TemperatureComponent).celsius < 100);
    assert.ok(cold.getComponent(TemperatureComponent).celsius > 20);
});

test("heat transfer conserves energy between the two objects", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const hot = createObject(entityManager, "Hot wood", "wood", 1, 100);

    const cold = createObject(entityManager, "Cold stone", "stone", 1, 20);

    const initialEnergy = 1700 * 100 + 800 * 20;

    thermalSystem.transferHeat(hot, cold, 10, 1);

    const finalEnergy =
        1700 * hot.getComponent(TemperatureComponent).celsius +
        800 * cold.getComponent(TemperatureComponent).celsius;

    assert.ok(Math.abs(finalEnergy - initialEnergy) < 1e-8);
});

test("heat transfer cannot overshoot equilibrium", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const hot = createObject(entityManager, "Hot", "wood", 1, 100);

    const cold = createObject(entityManager, "Cold", "stone", 1, 20);

    thermalSystem.transferHeat(hot, cold, 1_000_000, 100);

    assert.ok(
        hot.getComponent(TemperatureComponent).celsius >=
            cold.getComponent(TemperatureComponent).celsius,
    );
});

test("invalid energy is rejected", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const object = createObject(entityManager, "Wood", "wood", 1, 20);

    assert.throws(() => thermalSystem.applyEnergy(object, NaN));
});

test("objects without temperature cannot receive heat", () => {
    const { entityManager, thermalSystem } = createThermalSimulation();

    const entity = entityManager.createEntity("No temperature");
    entity.addComponent(
        new MaterialComponent([
            {
                id: "main",
                materialId: "wood",
                quantity: 1,
                unit: "mass",
            },
        ]),
    );

    assert.throws(
        () => thermalSystem.applyEnergy(entity, 100),
        /TemperatureComponent/,
    );
});
