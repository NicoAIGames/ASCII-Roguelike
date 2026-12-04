import { TerrainRegistry } from "../world/terrainRegistry.js";
import { EnemyArchetypeRegistry } from "../systems/enemyArchetypeRegistry.js";

/** Default terrain JSON identifiers loaded at startup. */
export const DEFAULT_TERRAIN_IDS = Object.freeze([
    "wall",
    "floor",
    "door",
    "open_door",
    "stairs_up",
    "stairs_down",
]);

/** Fetches terrain JSON definitions and registers them into a `TerrainRegistry`. */
export async function loadTerrainRegistry(terrainIds = DEFAULT_TERRAIN_IDS) {
    const registry = new TerrainRegistry();

    for (const id of terrainIds) {
        const response = await fetch(`./src/data/terrains/${id}.json`);

        if (!response.ok) {
            throw new Error(`Failed to load terrain definition: ${id}`);
        }

        const definition = await response.json();
        registry.register(definition);
    }

    return registry;
}

/** Fetches enemy archetype definitions and returns an `EnemyArchetypeRegistry`. */
export async function loadEnemyArchetypes() {
    const response = await fetch("./src/data/enemies/basicEnemies.json");

    if (!response.ok) {
        throw new Error("Failed to load enemy archetypes.");
    }

    const definitions = await response.json();
    return new EnemyArchetypeRegistry(definitions);
}
