import { PositionComponent } from "../components/positionComponent.js";
import { IdentityComponent } from "../components/identityComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { SpeedComponent } from "../components/speedComponent.js";
import { ActionPointComponent } from "../components/actionPointComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";
import { MovementComponent } from "../components/movementComponent.js";
import { AttributeComponent } from "../components/attributeComponent.js";
import { StatModifierComponent } from "../components/statModifierComponent.js";
import { InventoryComponent } from "../components/inventoryComponent.js";
import { EquipmentComponent } from "../components/equipmentComponent.js";

/**
 * Instantiates enemy entities from registered archetypes, attaching all
 * standard gameplay components required for positioning, movement, combat, and AI.
 */
export class EnemyFactory {
    /**
     * @param {object} entityManager - Entity manager used to allocate new entities.
     * @param {import("./enemyArchetypeRegistry.js").EnemyArchetypeRegistry} archetypeRegistry - Archetype definitions source.
     */
    constructor(entityManager, archetypeRegistry) {
        if (
            !entityManager ||
            typeof entityManager.createEntity !== "function"
        ) {
            throw new TypeError("A valid EntityManager is required.");
        }

        if (!archetypeRegistry || typeof archetypeRegistry.get !== "function") {
            throw new TypeError("A valid EnemyArchetypeRegistry is required.");
        }

        this.entityManager = entityManager;
        this.archetypeRegistry = archetypeRegistry;
    }

    /**
     * Creates and returns a fully configured enemy entity at `(x, y, z)`.
     *
     * @param {string} archetypeId - Registered enemy archetype ID.
     * @param {number} x - Initial tile x-coordinate.
     * @param {number} y - Initial tile y-coordinate.
     * @param {number} [z=0] - Initial dungeon depth.
     * @returns {object} Newly created entity with all enemy components attached.
     */
    createEnemy(archetypeId, x, y, z = 0) {
        if (typeof archetypeId !== "string" || !archetypeId.trim()) {
            throw new TypeError(
                "Enemy archetype ID must be a non-empty string.",
            );
        }

        const definition = this.archetypeRegistry.get(archetypeId);

        if (!definition) {
            throw new Error(`Unknown enemy archetype: ${archetypeId}`);
        }

        // Construct components before creating the entity.
        // Invalid input therefore cannot leave an incomplete entity behind.
        const components = [
            new PositionComponent(x, y, z),
            new IdentityComponent({
                name: definition.name,
                description: definition.description,
                tags: definition.tags,
            }),
            new MovementComponent({
                modes: ["walk"],
            }),
            new HealthComponent(definition.maxHealth, definition.maxHealth),
            new SpeedComponent(definition.speed),
            new ActionPointComponent(100),
            new CombatStatsComponent({
                damageDice: definition.damageDice,
                toHitBonus: definition.toHitBonus ?? 0,
                evasionBonus: definition.evasionBonus ?? 0,
                flatArmor: definition.flatArmor ?? 0,
                percentArmor: definition.percentArmor ?? 0,
                damageMultiplier: definition.damageMultiplier ?? 1,
            }),
            new EnemyComponent(definition.id, {
                xpReward: definition.xpReward ?? 0,
                isHumanoid: Boolean(definition.isHumanoid),
            }),
        ];

        if (definition.isHumanoid) {
            components.push(
                new AttributeComponent(definition.baseAttributes ?? {}),
                new StatModifierComponent(),
                new InventoryComponent(),
                new EquipmentComponent(),
            );
        }

        const entity = this.entityManager.createEntity(definition.name);

        for (const component of components) {
            entity.addComponent(component);
        }

        return entity;
    }
}
