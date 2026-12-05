import { HealthComponent } from "../components/healthComponent.js";
import { MovementSystem } from "../systems/movementSystem.js";
import { CombatSystem } from "../systems/combatSystem.js";
import { StatResolver } from "../systems/statResolver.js";
import { DoorSystem } from "../systems/doorSystem.js";
import { PerceptionSystem } from "../systems/perceptionSystem.js";
import { EnemyAISystem } from "../systems/enemyAISystem.js";
import { ProcessSystem } from "../systems/processSystem.js";

/**
 * Builds floor-scoped gameplay systems backed by that floor's SpatialIndex.
 */
export function createFloorContext({
    level,
    entityManager,
    terrainRegistry,
    enemyArchetypeRegistry,
    processDefinitionRegistry,
    interactionResolver = null,
    statResolver = new StatResolver(),
    combatRandom = Math.random,
    lootAccess = null,
    player,
    isPlayerInvulnerable,
    eventBus = null,
    perceptionRange = 8,
}) {
    const spatialIndex = level.spatialIndex;

    // Query only entities indexed on this floor rather than scanning all floors.
    const floorEntityManager = {
        getEntity(entityId) {
            return entityManager.getEntity(entityId);
        },

        getEntitiesWith(...components) {
            return spatialIndex.getEntitiesWith(...components);
        },

        getAllEntities() {
            return spatialIndex.getAllEntities();
        },
    };

    const movementSystem = new MovementSystem({
        entityManager,
        spatialIndex,
        terrainRegistry,
        eventBus,
    });

    const combatSystem = new CombatSystem({
        entityManager,
        spatialIndex,
        statResolver,
        random: combatRandom,
    });

    const originalAttack = combatSystem.attack.bind(combatSystem);
    combatSystem.attack = (attackerId, targetId) => {
        if (isPlayerInvulnerable() && targetId === player.id) {
            const health = player.getComponent(HealthComponent);

            return {
                success: true,
                hit: true,
                attackerId,
                targetId,
                rolls: [],
                damageBonus: 0,
                damage: 0,
                remainingHealth: health.current,
                targetDefeated: false,
                targetDestroyed: false,
                invulnerable: true,
            };
        }

        return originalAttack(attackerId, targetId);
    };

    const doorSystem = new DoorSystem({
        entityManager,
        spatialIndex,
    });

    const perceptionSystem = new PerceptionSystem({
        spatialIndex,
        terrainRegistry,
    });

    const enemyAISystem = new EnemyAISystem({
        entityManager: floorEntityManager,
        spatialIndex,
        movementSystem,
        combatSystem,
        doorSystem,
        perceptionSystem,
        terrainRegistry,
        archetypeRegistry: enemyArchetypeRegistry,
        lootAccess,
        perceptionRange,
    });

    const processSystem = new ProcessSystem(
        floorEntityManager,
        processDefinitionRegistry,
        interactionResolver,
    );

    return {
        spatialIndex,
        movementSystem,
        combatSystem,
        doorSystem,
        perceptionSystem,
        enemyAISystem,
        processSystem,
    };
}
