import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { ProcessStore } from "../../src/processes/processStore.js";
import { ProcessDefinitionRegistry } from "../../src/processes/processDefinitionRegistry.js";
import { ProcessSystem } from "../../src/systems/processSystem.js";

describe("Unified Process Framework", () => {
    it("creates and isolates processes in ProcessStore", () => {
        const store = new ProcessStore();

        const first = store.addProcess({ type: "poison", intensity: 2 });
        const second = store.addProcess({ type: "poison", intensity: 3 });

        assert.notEqual(first.id, second.id);
        assert.equal(store.getProcesses().length, 2);

        first.intensity = 999;
        assert.equal(store.getProcess(first.id).intensity, 2);
    });

    it("supports all stacking modes in ProcessStore", () => {
        const store = new ProcessStore();

        store.addProcess({
            type: "fire",
            stackingMode: "intensity",
            intensity: 2,
            duration: 3,
        });
        store.addProcess({
            type: "fire",
            stackingMode: "intensity",
            intensity: 4,
            duration: 5,
        });

        const merged = store.getProcesses("fire");
        assert.equal(merged.length, 1);
        assert.equal(merged[0].intensity, 6);
        assert.equal(merged[0].duration, 5);
    });

    it("advances and expires tile-targeted processes in ProcessSystem", () => {
        const entityManager = new EntityManager();
        const registry = new ProcessDefinitionRegistry();
        const ticks = [];

        registry.register({
            id: "tile_fire",
            stackingMode: "intensity",
            updateInterval: 2,
            update({ entity, target, process, elapsedTime, context }) {
                ticks.push({
                    entity,
                    target,
                    intensity: process.intensity,
                    elapsedTime,
                    worldTime: context.worldTime,
                });
            },
        });

        const system = new ProcessSystem(entityManager, registry);

        const added = system.addTileProcess(
            { x: 4, y: 7, z: 0 },
            {
                type: "tile_fire",
                stackingMode: "intensity",
                intensity: 3,
                duration: 4,
            },
        );

        assert.equal(system.getTileProcesses({ x: 4, y: 7, z: 0 }).length, 1);

        system.update({ worldTime: 0 });
        assert.equal(ticks.length, 0);

        system.update({ worldTime: 2 });
        assert.equal(ticks.length, 1);
        assert.deepEqual(ticks[0], {
            entity: null,
            target: { type: "tile", x: 4, y: 7, z: 0 },
            intensity: 3,
            elapsedTime: 2,
            worldTime: 2,
        });

        system.update({ worldTime: 4 });
        assert.equal(ticks.length, 2);
        assert.equal(
            system.getTileProcesses({ x: 4, y: 7, z: 0 }).length,
            0,
        );
        assert.equal(
            system.removeTileProcess({ x: 4, y: 7, z: 0 }, added.id),
            false,
        );
    });

    it("validates tile coordinates and allows manual removal", () => {
        const entityManager = new EntityManager();
        const registry = new ProcessDefinitionRegistry();
        const system = new ProcessSystem(entityManager, registry);

        assert.throws(
            () => system.addTileProcess({ x: 1.5, y: 2 }, { type: "fire" }),
            TypeError,
        );

        const proc = system.addTileProcess(
            { x: 2, y: 3, z: 0 },
            { type: "fire", duration: 10 },
        );
        assert.equal(system.getTileProcesses({ x: 2, y: 3, z: 0 }).length, 1);
        assert.equal(
            system.removeTileProcess({ x: 2, y: 3, z: 0 }, proc.id),
            true,
        );
        assert.equal(system.getTileProcesses({ x: 2, y: 3, z: 0 }).length, 0);
    });
});
