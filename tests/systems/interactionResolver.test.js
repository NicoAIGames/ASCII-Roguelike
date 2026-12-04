import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { Entity } from "../../src/ecs/entity.js";
import { MaterialRegistry } from "../../src/materials/materialRegistry.js";
import { MaterialComponent } from "../../src/components/materialComponent.js";
import { InteractionModifierComponent } from "../../src/components/interactionModifierComponent.js";
import { InteractionResolver } from "../../src/systems/interactionResolver.js";

import wood from "../../src/materials/definitions/wood.json" with { type: "json" };
import steel from "../../src/materials/definitions/steel.json" with { type: "json" };

function createRegistry() {
    const registry = new MaterialRegistry();
    registry.register(wood);
    registry.register(steel);
    return registry;
}

function createTarget(rules = []) {
    const entity = new Entity(1, "Test Target");

    if (rules.length > 0) {
        entity.addComponent(new InteractionModifierComponent(rules));
    }

    return entity;
}

describe("Interaction Resolver", () => {
    it("passes interactions through unchanged without modifiers", () => {
        const resolver = new InteractionResolver(createRegistry());
        const target = createTarget();

        const result = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
        });

        assert.equal(result.finalMagnitude, 100);
    });

    it("applies resistance multipliers", () => {
        const resolver = new InteractionResolver(createRegistry());

        const target = createTarget([
            {
                id: "fire-resistance",
                interactionType: "fire_damage",
                mode: "multiply",
                value: 0.5,
            },
        ]);

        const result = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
        });

        assert.equal(result.finalMagnitude, 50);
        assert.equal(result.preventedMagnitude, 50);
    });

    it("supports immunity", () => {
        const resolver = new InteractionResolver(createRegistry());

        const target = createTarget([
            {
                id: "fire-immunity",
                interactionType: "fire_damage",
                mode: "immune",
            },
        ]);

        const result = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
        });

        assert.equal(result.finalMagnitude, 0);
        assert.equal(result.preventedMagnitude, 100);
    });

    it("supports absorption", () => {
        const resolver = new InteractionResolver(createRegistry());

        const target = createTarget([
            {
                id: "fire-absorption",
                interactionType: "fire_damage",
                mode: "absorb",
                value: 0.75,
            },
        ]);

        const result = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
        });

        assert.equal(result.finalMagnitude, 25);
        assert.equal(result.absorbedMagnitude, 75);
    });

    it("supports conditional temperature thresholds", () => {
        const resolver = new InteractionResolver(createRegistry());

        const target = createTarget([
            {
                id: "ordinary-fire-immunity",
                interactionType: "fire_damage",
                mode: "immune",
                condition: {
                    maxTemperatureC: 800,
                },
            },
        ]);

        const ordinaryFire = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
            temperatureC: 500,
        });

        const extremeHeat = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
            temperatureC: 1000,
        });

        assert.equal(ordinaryFire.finalMagnitude, 0);
        assert.equal(extremeHeat.finalMagnitude, 100);
    });

    it("supports multiple modifiers in priority order", () => {
        const resolver = new InteractionResolver(createRegistry());

        const target = createTarget([
            {
                id: "resistance",
                interactionType: "fire_damage",
                mode: "multiply",
                value: 0.5,
                priority: 1,
            },
            {
                id: "additional-resistance",
                interactionType: "fire_damage",
                mode: "multiply",
                value: 0.5,
                priority: 2,
            },
        ]);

        const result = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
        });

        assert.equal(result.finalMagnitude, 25);
    });

    it("applies material modifiers proportionally to material mass", () => {
        const registry = new MaterialRegistry();

        const modifiedWood = structuredClone(wood);
        modifiedWood.interactionModifiers = [
            {
                id: "wood-fire-vulnerability",
                interactionType: "fire_damage",
                mode: "multiply",
                value: 2,
            },
        ];

        registry.register(modifiedWood);
        registry.register(steel);

        const target = createTarget();

        target.addComponent(
            new MaterialComponent([
                {
                    id: "wood-part",
                    materialId: "wood",
                    quantity: 1,
                    unit: "mass",
                },
                {
                    id: "steel-part",
                    materialId: "steel",
                    quantity: 1,
                    unit: "mass",
                },
            ]),
        );

        const resolver = new InteractionResolver(registry);

        const result = resolver.resolve({
            target,
            interactionType: "fire_damage",
            magnitude: 100,
        });

        assert.equal(result.finalMagnitude, 150);
    });

    it("does not apply rules for unrelated interaction types", () => {
        const resolver = new InteractionResolver(createRegistry());

        const target = createTarget([
            {
                id: "fire-resistance",
                interactionType: "fire_damage",
                mode: "multiply",
                value: 0,
            },
        ]);

        const result = resolver.resolve({
            target,
            interactionType: "poison_damage",
            magnitude: 100,
        });

        assert.equal(result.finalMagnitude, 100);
    });

    it("rejects invalid interaction magnitudes", () => {
        const resolver = new InteractionResolver(createRegistry());
        const target = createTarget();

        assert.throws(() =>
            resolver.resolve({
                target,
                interactionType: "fire_damage",
                magnitude: -10,
            }),
        );
    });
});
