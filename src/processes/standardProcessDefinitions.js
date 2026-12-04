import { HealthComponent } from "../components/healthComponent.js";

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

    health.current = Math.max(0, health.current - finalDamage);
}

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
