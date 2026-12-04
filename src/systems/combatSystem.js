import { PositionComponent } from "../components/positionComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { IdentityComponent } from "../components/identityComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";

export class CombatSystem {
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
