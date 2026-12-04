import test from "node:test";
import assert from "node:assert/strict";

import { GameSession } from "../../src/app/gameSession.js";
import { TerrainRegistry } from "../../src/world/terrainRegistry.js";
import { EnemyArchetypeRegistry } from "../../src/systems/enemyArchetypeRegistry.js";
import { GameSettings } from "../../src/config/gameSettings.js";
import { Translator } from "../../src/i18n/translator.js";
import { PositionComponent } from "../../src/components/positionComponent.js";
import { DUNGEON_TERRAIN } from "../../src/world/dungeonConstants.js";

function createTestSession() {
    const terrainRegistry = new TerrainRegistry();
    for (const def of [
        {
            id: "wall",
            name: "Wall",
            movement: { walkable: false, cost: 1 },
            vision: { opacity: 1 },
            tags: ["solid"],
        },
        {
            id: "floor",
            name: "Floor",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["walkable"],
        },
        {
            id: "door",
            name: "Closed Door",
            movement: { walkable: false, cost: 1 },
            vision: { opacity: 1 },
            tags: ["door"],
        },
        {
            id: "open_door",
            name: "Open Door",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["door", "open"],
        },
        {
            id: "stairs_up",
            name: "Up",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["stairs"],
        },
        {
            id: "stairs_down",
            name: "Down",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["stairs"],
        },
    ]) {
        terrainRegistry.register(def);
    }

    const enemyArchetypeRegistry = new EnemyArchetypeRegistry([
        {
            id: "cave_rat",
            name: "Cave Rat",
            glyph: "r",
            color: "#e05a47",
            maxHealth: 6,
            speed: 1.2,
            damageDice: { count: 1, sides: 3, bonus: 0 },
        },
        {
            id: "cave_bat",
            name: "Cave Bat",
            glyph: "b",
            color: "#c96bff",
            maxHealth: 4,
            speed: 1.5,
            damageDice: { count: 1, sides: 2, bonus: 0 },
        },
    ]);

    const logs = [];
    const session = new GameSession({
        terrainRegistry,
        enemyArchetypeRegistry,
        settings: new GameSettings(),
        translator: new Translator(),
        onLog: (msg) => logs.push(msg),
    });

    return { session, logs };
}

test("GameSession.waitTurn spends a turn without moving the player", () => {
    const { session, logs } = createTestSession();
    const pos = session.player.getComponent(PositionComponent);
    const start = { x: pos.x, y: pos.y };

    assert.equal(session.waitTurn(), true);
    assert.deepEqual({ x: pos.x, y: pos.y }, start);
    assert.equal(logs[logs.length - 1], "You wait.");
});

test("GameSession.getAvailableContextActions detects adjacent doors and stairs", () => {
    const { session } = createTestSession();
    const pos = session.player.getComponent(PositionComponent);
    const world = session.activeLevel.world;

    // Place a closed door east and an open door north of the player.
    world.setTerrain(pos.x + 1, pos.y, DUNGEON_TERRAIN.DOOR);
    world.setTerrain(pos.x, pos.y - 1, DUNGEON_TERRAIN.OPEN_DOOR);

    const actions = session.getAvailableContextActions();
    assert.equal(actions.canOpenDoor, true);
    assert.equal(actions.canCloseDoor, true);
    assert.ok(actions.openDoorDirections.some((d) => d.dx === 1 && d.dy === 0));
    assert.ok(
        actions.closeDoorDirections.some((d) => d.dx === 0 && d.dy === -1),
    );
});

test("GameSession.teleportToStairs handles ascending and descending stairs separately", () => {
    const { session, logs } = createTestSession();
    const pos = session.player.getComponent(PositionComponent);

    // Floor 1 has no ascending stairs.
    assert.equal(session.teleportToStairs("up"), false);
    assert.equal(
        logs[logs.length - 1],
        "There are no ascending stairs on this floor.",
    );

    // Descending stairs exist and move the player onto them.
    assert.equal(session.teleportToStairs("down"), true);
    assert.equal(pos.x, session.activeLevel.stairs.down.x);
    assert.equal(pos.y, session.activeLevel.stairs.down.y);
});
