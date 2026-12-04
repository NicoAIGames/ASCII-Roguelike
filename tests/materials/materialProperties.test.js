import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { MaterialRegistry } from "../../src/materials/materialRegistry.js";
import { MaterialComponent } from "../../src/components/materialComponent.js";
import { MaterialProperties } from "../../src/materials/materialProperties.js";

import wood from "../../src/materials/definitions/wood.json" with { type: "json" };
import stone from "../../src/materials/definitions/stone.json" with { type: "json" };
import steel from "../../src/materials/definitions/steel.json" with { type: "json" };

function createRegistry() {
    const registry = new MaterialRegistry();

    registry.register(wood);
    registry.register(stone);
    registry.register(steel);

    return registry;
}

describe("Material Properties", () => {
    it("calculates total mass from different materials", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "blade",
                materialId: "steel",
                quantity: 0.8,
                unit: "mass",
            },
            {
                id: "handle",
                materialId: "wood",
                quantity: 0.2,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.ok(Math.abs(properties.getTotalMassKg() - 1) < 0.000001);
    });

    it("converts volume into mass using material density", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "stone-body",
                materialId: "stone",
                quantity: 0.01,
                unit: "volume",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.ok(Math.abs(properties.getTotalMassKg() - 26) < 0.000001);
    });

    it("converts mass into volume using material density", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "steel-body",
                materialId: "steel",
                quantity: 7.85,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.ok(Math.abs(properties.getTotalVolumeM3() - 0.001) < 0.000001);
    });

    it("calculates individual material quantities", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "blade",
                materialId: "steel",
                quantity: 0.8,
                unit: "mass",
            },
            {
                id: "handle",
                materialId: "wood",
                quantity: 0.2,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.equal(properties.getMaterialMassKg("steel"), 0.8);
        assert.equal(properties.getMaterialMassKg("wood"), 0.2);
    });

    it("calculates material fractions", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "blade",
                materialId: "steel",
                quantity: 0.8,
                unit: "mass",
            },
            {
                id: "handle",
                materialId: "wood",
                quantity: 0.2,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.equal(properties.getMassFraction("steel"), 0.8);
        assert.equal(properties.getMassFraction("wood"), 0.2);
    });

    it("detects whether an entity contains a material", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "body",
                materialId: "wood",
                quantity: 5,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.equal(properties.containsMaterial("wood"), true);
        assert.equal(properties.containsMaterial("steel"), false);
    });

    it("calculates total heat capacity", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "body",
                materialId: "wood",
                quantity: 2,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.equal(properties.getTotalHeatCapacityJPerK(), 3400);
    });

    it("calculates effective specific heat capacity", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "body",
                materialId: "wood",
                quantity: 2,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.equal(
            properties.getEffectiveSpecificHeatCapacityJPerKgK(),
            1700,
        );
    });

    it("rejects compositions with unknown materials", () => {
        const registry = createRegistry();

        const composition = new MaterialComponent([
            {
                id: "body",
                materialId: "unknown-material",
                quantity: 1,
                unit: "mass",
            },
        ]);

        const properties = new MaterialProperties(composition, registry);

        assert.throws(() => properties.getTotalMassKg(), /Unknown material/);
    });
});
