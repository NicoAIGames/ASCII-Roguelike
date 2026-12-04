import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { MaterialRegistry } from "../../src/materials/materialRegistry.js";

import wood from "../../src/materials/definitions/wood.json" with { type: "json" };
import stone from "../../src/materials/definitions/stone.json" with { type: "json" };
import steel from "../../src/materials/definitions/steel.json" with { type: "json" };

describe("Material Registry", () => {
    it("registers valid materials", () => {
        const registry = new MaterialRegistry();

        registry.register(wood);

        assert.equal(registry.has("wood"), true);
        assert.equal(registry.get("wood").name, "Wood");
    });

    it("registers multiple materials", () => {
        const registry = new MaterialRegistry();

        registry.register(wood);
        registry.register(stone);
        registry.register(steel);

        assert.equal(registry.getAll().length, 3);
    });

    it("rejects duplicate material IDs", () => {
        const registry = new MaterialRegistry();

        registry.register(wood);

        assert.throws(() => registry.register(wood), /already registered/);
    });

    it("rejects invalid material definitions", () => {
        const registry = new MaterialRegistry();

        assert.throws(
            () => registry.register({ id: "invalid" }),
            /non-empty string|properties/,
        );
    });

    it("rejects invalid physical properties", () => {
        const registry = new MaterialRegistry();

        const invalidWood = structuredClone(wood);
        invalidWood.physical.densityKgPerM3 = -10;

        assert.throws(() => registry.register(invalidWood), /densityKgPerM3/);
    });

    it("rejects invalid combustion properties", () => {
        const registry = new MaterialRegistry();

        const invalidWood = structuredClone(wood);
        invalidWood.combustion.flammability = 2;

        assert.throws(() => registry.register(invalidWood), /flammability/);
    });

    it("prevents accidental modification of registered definitions", () => {
        const registry = new MaterialRegistry();

        const registeredWood = registry.register(wood);

        assert.throws(() => {
            registeredWood.physical.densityKgPerM3 = 100;
        }, TypeError);

        assert.equal(registry.get("wood").physical.densityKgPerM3, 600);
    });

    it("keeps different materials independent", () => {
        const registry = new MaterialRegistry();

        registry.register(wood);
        registry.register(stone);
        registry.register(steel);

        assert.equal(registry.get("wood").combustion.flammability, 0.9);
        assert.equal(registry.get("stone").combustion.flammability, 0);
        assert.equal(registry.get("steel").thermal.conductivityWPerMK, 45);
    });
});
