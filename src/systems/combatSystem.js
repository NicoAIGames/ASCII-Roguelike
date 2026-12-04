import { PositionComponent } from "../components/positionComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { IdentityComponent } from "../components/identityComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";

/**
 * Resolves melee combat attacks between adjacent entities on the same depth,
 * rolling dice damage and removing defeated enemy entities from the world.
 */
export class CombatSystem {
    /**
     * @param {object} options
     * @param {object} options.entityManager - Entity registry/lifecycle manager.
     * @param {object} options.spatialIndex - Spatial index tracking entity positions.
     * @param {Function} [options.random=Math.random] - RNG returning values in [0, 1).
     */
    constructor({ entityManager, spatialIndex, random = Math.random }) {
        if (!entityManager || typeof entityManager.getEntity !== "function") {
            throw new TypeError("A valid EntityManager is required.");
        }

        if (!spatialIndex || typeof spatialIndex.removeEntity !== "function") {
            throw new TypeError("A valid SpatialIndex is required.");
        }

        if (typeof random !== "function") {
            throw new TypeError("Random must be a function.");
        }

        this.entityManager = entityManager;
        this.spatialIndex = spatialIndex;
        this.random = random;
    }

    /**
     * Rolls `dice.count` dice with `dice.sides` faces, adds `dice.bonus`,
     * and clamps the total at 0.
     *
     * @param {{count: number, sides: number, bonus: number}} dice - Damage dice specification.
     * @returns {{rolls: number[], bonus: number, total: number}}
     */
    rollDamage(dice) {
        let total = dice.bonus;
        const rolls = [];

        for (let i = 0; i < dice.count; i++) {
            const randomValue = this.random();

            if (
                typeof randomValue !== "number" ||
                !Number.isFinite(randomValue) ||
                randomValue < 0 ||
                randomValue >= 1
            ) {
                throw new RangeError(
                    "Random function must return a number from 0 (inclusive) to 1 (exclusive).",
                );
            }

            const roll = Math.floor(randomValue * dice.sides) + 1;

            rolls.push(roll);
            total += roll;
        }

        return {
            rolls,
            bonus: dice.bonus,
            total: Math.max(0, total),
        };
    }

    /**
     * Executes a melee attack from `attackerId` against `targetId` if both
     * are active, validly equipped with required components, and Chebyshev-adjacent
     * on the same z-level.
     *
     * @param {number} attackerId - Entity ID of the attacker.
     * @param {number} targetId - Entity ID of the target.
     * @returns {object} Attack outcome describing success/failure, damage, and defeat/destruction state.
     */
    attack(attackerId, targetId) {
        if (!Number.isInteger(attackerId) || !Number.isInteger(targetId)) {
            throw new TypeError("Attacker and target IDs must be integers.");
        }

        if (attackerId === targetId) {
            return { success: false, reason: "cannot_attack_self" };
        }

        const attacker = this.entityManager.getEntity(attackerId);
        const target = this.entityManager.getEntity(targetId);

        if (!attacker || !attacker.active) {
            return { success: false, reason: "invalid_attacker" };
        }

        if (!target || !target.active) {
            return { success: false, reason: "invalid_target" };
        }

        const attackerPosition = attacker.getComponent(PositionComponent);
        const targetPosition = target.getComponent(PositionComponent);
        const attackerStats = attacker.getComponent(CombatStatsComponent);
        const targetHealth = target.getComponent(HealthComponent);

        if (!attackerPosition || !attackerStats) {
            return { success: false, reason: "attacker_cannot_attack" };
        }

        if (!targetPosition || !targetHealth) {
            return { success: false, reason: "target_cannot_be_damaged" };
        }

        if (!targetHealth.isAlive) {
            return { success: false, reason: "target_already_dead" };
        }

        // Melee range requires 8-way adjacency (Chebyshev distance === 1) on the same z-level.
        const dx = Math.abs(attackerPosition.x - targetPosition.x);
        const dy = Math.abs(attackerPosition.y - targetPosition.y);

        if (attackerPosition.z !== targetPosition.z || Math.max(dx, dy) !== 1) {
            return { success: false, reason: "out_of_range" };
        }

        const dice = attackerStats.getDamageDice();
        const damageRoll = this.rollDamage(dice);

        const previousHealth = targetHealth.current;
        const damage = Math.min(damageRoll.total, previousHealth);

        targetHealth.current -= damage;

        const targetIdentity = target.getComponent(IdentityComponent);
        const targetName = targetIdentity?.name ?? target.name;

        const targetDefeated = !targetHealth.isAlive;
        // Enemies are immediately purged from the spatial index and entity manager
        // on defeat, whereas non-enemy targets (e.g., player) remain for game-over handling.
        const targetDestroyed =
            targetDefeated && target.hasComponent(EnemyComponent);

        if (targetDestroyed) {
            this.spatialIndex.removeEntity(targetId);
            this.entityManager.destroyEntity(targetId);
        }

        return {
            success: true,
            attackerId,
            targetId,
            targetName,
            rolls: damageRoll.rolls,
            damageBonus: damageRoll.bonus,
            damage,
            remainingHealth: targetDestroyed ? 0 : targetHealth.current,
            targetDefeated,
            targetDestroyed,
        };
    }
}
