import test from "node:test";
import assert from "node:assert/strict";

import {
    DEFAULT_ENEMY_COLOR,
    TERRAIN_COLORS,
    getTerrainRenderColor,
} from "../../src/ui/renderPalette.js";
import { EnemyArchetypeRegistry } from "../../src/systems/enemyArchetypeRegistry.js";
import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { EntityManager } from "../../src/ecs/entityManager.js";
import { PositionComponent } from "../../src/components/positionComponent.js";
import { EnemyComponent } from "../../src/components/enemyComponent.js";

test("Render palette keeps terrain colors consistent and enemy colors distinct", () => {
    assert.equal(getTerrainRenderColor("wall", true), TERRAIN_COLORS.wall.visible);
    assert.equal(getTerrainRenderColor("wall", false), TERRAIN_COLORS.wall.explored);
    assert.notEqual(DEFAULT_ENEMY_COLOR, TERRAIN_COLORS.floor.visible);
    assert.notEqual(DEFAULT_ENEMY_COLOR, TERRAIN_COLORS.wall.visible);
});

test("EnemyArchetypeRegistry preserves optional color when provided", () => {
    const registry = new EnemyArchetypeRegistry([
        {
            id: "rat",
            name: "Rat",
            glyph: "r",
            color: "#e05a47",
            maxHealth: 5,
            speed: 1,
            damageDice: { count: 1, sides: 2, bonus: 0 },
        },
    ]);

    assert.equal(registry.get("rat").color, "#e05a47");
});

test("GridWorld.getTerrain and SpatialIndex.getEntitiesWith operate without cloning tiles", () => {
    const world = new GridWorld(10, 10, 1, "floor");
    world.setTerrain(2, 3, "door");

    assert.equal(world.getTerrain(2, 3), "door");
    assert.equal(world.getTerrain(-1, 0), null);

    const entityManager = new EntityManager();
    const spatialIndex = new SpatialIndex(world);

    const rat = entityManager.createEntity("Rat");
    rat.addComponent(new PositionComponent(2, 2));
    rat.addComponent(new EnemyComponent("cave_rat"));
    spatialIndex.addEntity(rat);

    const offFloor = entityManager.createEntity("OffFloor");
    offFloor.addComponent(new PositionComponent(1, 1));
    offFloor.addComponent(new EnemyComponent("cave_rat"));

    assert.deepEqual(
        spatialIndex.getEntitiesWith(PositionComponent, EnemyComponent),
        [rat],
    );
});
