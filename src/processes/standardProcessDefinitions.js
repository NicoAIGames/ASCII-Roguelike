import { HealthComponent } from "../components/healthComponent.js";

/**
 * Applies damage from a periodic process tick to an entity's HealthComponent,
 * passing the raw magnitude through InteractionResolver when available.
 */
function applyDamage({
    entity,
    interactionResolver,
    interactionType,
    magnitude,
}) {
    const health = entity.getComponent(HealthComponent);

    if (!health || health.current <= 0) {
        return;
    }

    let finalDamage = magnitude;

    if (interactionResolver) {
        const result = interactionResolver.resolve({
            target: entity,
            interactionType,
            magnitude,
        });

        finalDamage = result.finalMagnitude;
    }

    // Clamp health at 0 so periodic damage never drives current HP negative.
    health.current = Math.max(0, health.current - finalDamage);
}

/**
 * Registers the built-in status/hazard process definitions ("poison" and "fire")
 * on the given ProcessDefinitionRegistry.
 *
 * @param {import("./processDefinitionRegistry.js").ProcessDefinitionRegistry} registry - Target registry.
 */
export function registerStandardProcessDefinitions(registry) {
    registry.register({
        id: "poison",
        stackingMode: "independent",
        updateInterval: 1,

        update({ entity, process, elapsedTime, context }) {
            const damagePerIntensity =
                process.parameters.damagePerIntensityPerTime ?? 1;

            applyDamage({
                entity,
                interactionResolver: context.interactionResolver,
                interactionType: "poison_damage",
                magnitude: process.intensity * damagePerIntensity * elapsedTime,
            });
        },
    });

    registry.register({
        id: "fire",
        stackingMode: "intensity",
        updateInterval: 1,

        update({ entity, process, elapsedTime, context }) {
            const damagePerIntensity =
                process.parameters.damagePerIntensityPerTime ?? 0.5;

            applyDamage({
                entity,
                interactionResolver: context.interactionResolver,
                interactionType: "fire_damage",
                magnitude: process.intensity * damagePerIntensity * elapsedTime,
            });
        },
    });
}
