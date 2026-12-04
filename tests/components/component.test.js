import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { PositionComponent } from "../../src/components/positionComponent.js";
import { IdentityComponent } from "../../src/components/identityComponent.js";
import { MaterialComponent } from "../../src/components/materialComponent.js";
import { PhysicalComponent } from "../../src/components/physicalComponent.js";
import { HealthComponent } from "../../src/components/healthComponent.js";
import { TemperatureComponent } from "../../src/components/temperatureComponent.js";
import { TemporalComponent } from "../../src/components/temporalComponent.js";

import { EntityManager } from "../../src/ecs/entityManager.js";

describe("Entity Components", () => {
    it("creates valid positions", () => {
        const position = new PositionComponent(10, 20, 2);

        assert.equal(position.x, 10);
        assert.equal(position.y, 20);
        assert.equal(position.z, 2);
        assert.throws(() => new PositionComponent(1.5, 2));
    });

    it("manages identity and tags", () => {
        const identity = new IdentityComponent({
            name: "Wooden Golem",
            tags: ["creature", "construct", "creature"],
        });

        assert.equal(identity.name, "Wooden Golem");
        assert.equal(identity.tags.length, 2);
        assert.equal(identity.hasTag("construct"), true);

        identity.addTag("flammable");
        assert.equal(identity.hasTag("flammable"), true);

        identity.removeTag("construct");
        assert.equal(identity.hasTag("construct"), false);
    });

    it("supports multiple materials in one entity", () => {
        const materials = new MaterialComponent([
            {
                id: "blade",
                materialId: "steel",
                quantity: 0.8,
                unit: "mass",
                role: "blade",
            },
            {
                id: "handle",
                materialId: "wood",
                quantity: 0.2,
                unit: "mass",
                role: "handle",
            },
        ]);

        assert.equal(materials.parts.length, 2);
        assert.equal(materials.getPartsByMaterial("wood")[0].role, "handle");

        assert.throws(
            () =>
                new MaterialComponent([
                    {
                        id: "part",
                        materialId: "wood",
                        quantity: 1,
                        unit: "mass",
                    },
                    {
                        id: "part",
                        materialId: "steel",
                        quantity: 1,
                        unit: "mass",
                    },
                ]),
        );
    });

    it("stores physical properties", () => {
        const physical = new PhysicalComponent({
            massKg: 5,
            volumeM3: 0.02,
            durability: 80,
            maxDurability: 100,
        });

        assert.equal(physical.massKg, 5);
        assert.equal(physical.durability, 80);

        assert.throws(
            () =>
                new PhysicalComponent({
                    massKg: 5,
                    volumeM3: 0.02,
                    durability: 120,
                    maxDurability: 100,
                }),
        );
    });

    it("tracks health and survival", () => {
        const health = new HealthComponent(50, 100);

        assert.equal(health.isAlive, true);

        health.current = 0;
        assert.equal(health.isAlive, false);
    });

    it("stores temperature", () => {
        const temperature = new TemperatureComponent(150);

        assert.equal(temperature.celsius, 150);
    });

    it("stores temporal properties", () => {
        const temporal = new TemporalComponent({
            timeResistance: 0.75,
        });

        assert.equal(temporal.timeResistance, 0.75);
        assert.equal(temporal.immuneToTimeEffects, false);
    });

    it("allows entities to combine different components", () => {
        const manager = new EntityManager();

        const golem = manager.createEntity("Wooden Golem");

        golem
            .addComponent(
                new IdentityComponent({
                    name: "Wooden Golem",
                    tags: ["creature", "construct"],
                }),
            )
            .addComponent(new PositionComponent(5, 5))
            .addComponent(
                new MaterialComponent([
                    {
                        id: "body",
                        materialId: "wood",
                        quantity: 50,
                        unit: "mass",
                    },
                ]),
            )
            .addComponent(
                new PhysicalComponent({
                    massKg: 50,
                    volumeM3: 0.08,
                    durability: 100,
                    maxDurability: 100,
                }),
            )
            .addComponent(new HealthComponent(100, 100))
            .addComponent(new TemperatureComponent())
            .addComponent(new TemporalComponent());

        assert.equal(golem.hasComponent(HealthComponent), true);
        assert.equal(golem.hasComponent(MaterialComponent), true);
        assert.equal(
            golem.getComponent(IdentityComponent).hasTag("construct"),
            true,
        );
    });
});
