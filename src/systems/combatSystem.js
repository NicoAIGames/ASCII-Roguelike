import { PositionComponent } from "../components/positionComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { IdentityComponent } from "../components/identityComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";
import { StatResolver } from "./statResolver.js";
import { extractEntityHeldItems } from "./lootSystem.js";
import {
    computeHitChance,
    resolveMitigatedDamage,
} from "./attributeRules.js";

/**
 * Resolves melee combat attacks between adjacent entities on the same depth,
 * checking To-Hit vs. Evasion, adding attribute-scaled physical damage,
 * applying Percentage Armor then Flat Armor mitigation, and cleaning up defeated enemies.
 */
export class CombatSystem {
    /**
     * @param {object} options
     * @param {object} options.entityManager - Entity registry/lifecycle manager.
     * @param {object} options.spatialIndex - Spatial index tracking entity positions.
     * @param {StatResolver} [options.statResolver] - Stat resolver used for To-Hit, Evasion, Armor, and attribute bonuses.
     * @param {Function} [options.random=Math.random] - RNG returning values in [0, 1).
     */
    constructor({
        entityManager,
        spatialIndex,
        statResolver = new StatResolver(),
        random = Math.random,
    }) {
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
        this.statResolver = statResolver;
        this.random = random;
    }

    /**
     * Rolls `random()` and enforces `[0, 1)` bounds.
     */
    rollUnit() {
        const value = this.random();

        if (
            typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < 0 ||
            value >= 1
        ) {
            throw new RangeError(
                "Random function must return a number from 0 (inclusive) to 1 (exclusive).",
            );
        }

        return value;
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
            const randomValue = this.rollUnit();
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

        const attackerCombat = this.statResolver.getDerivedCombatStats(attacker);
        const targetCombat = this.statResolver.getDerivedCombatStats(target);

        const targetIdentity = target.getComponent(IdentityComponent);
        const targetName = targetIdentity?.name ?? target.name;
        const targetEnemyComponent = target.getComponent(EnemyComponent);
        const targetXpReward = targetEnemyComponent?.xpReward ?? 0;

        const hitChance = computeHitChance(
            attackerCombat.toHit,
            targetCombat.evasion,
        );
        const hitRoll = this.rollUnit();

        if (hitRoll >= hitChance) {
            return {
                success: true,
                hit: false,
                attackerId,
                targetId,
                targetName,
                hitChance,
                rolls: [],
                damageBonus: 0,
                rawDamage: 0,
                armorReduced: 0,
                damage: 0,
                remainingHealth: targetHealth.current,
                targetDefeated: false,
                targetDestroyed: false,
            };
        }

        const dice = attackerStats.getDamageDice();
        const damageRoll = this.rollDamage(dice);
        const rawDamage = Math.max(
            0,
            damageRoll.total + attackerCombat.physicalDamageBonus,
        );

        const mitigatedDamage = resolveMitigatedDamage({
            rawDamage,
            flatArmor: targetCombat.flatArmor,
            percentArmor: targetCombat.percentArmor,
            minDamageOnHit: targetCombat.minDamageOnHit,
        });

        const previousHealth = targetHealth.current;
        const damage = Math.min(mitigatedDamage, previousHealth);

        targetHealth.current -= damage;

        const targetDefeated = !targetHealth.isAlive;
        // Enemies are immediately purged from the spatial index and entity manager
        // on defeat, whereas non-enemy targets (e.g., player) remain for game-over handling.
        const targetDestroyed =
            targetDefeated && target.hasComponent(EnemyComponent);
        let targetDrops = [];
        const targetPosSnapshot = {
            x: targetPosition.x,
            y: targetPosition.y,
            z: targetPosition.z,
        };

        if (targetDestroyed) {
            targetDrops = extractEntityHeldItems(target);
            this.spatialIndex.removeEntity(targetId);
            this.entityManager.destroyEntity(targetId);
        }

        return {
            success: true,
            hit: true,
            attackerId,
            targetId,
            targetName,
            targetXpReward,
            targetDrops,
            targetPosition: targetPosSnapshot,
            hitChance,
            rolls: damageRoll.rolls,
            damageBonus:
                damageRoll.bonus + attackerCombat.physicalDamageBonus,
            rawDamage,
            armorReduced: Math.max(0, rawDamage - mitigatedDamage),
            damage,
            remainingHealth: targetDestroyed ? 0 : targetHealth.current,
            targetDefeated,
            targetDestroyed,
        };
    }

    /**
     * Resolves an instant-death effect against `targetId`, giving Willpower a
     * chance to either negate it cleanly or leave the defender standing at 1 HP.
     */
    applyInstantDeath(attackerId, targetId) {
        const target = this.entityManager.getEntity(targetId);
        if (!target || !target.active) {
            return { success: false, reason: "invalid_target" };
        }

        const targetHealth = target.getComponent(HealthComponent);
        if (!targetHealth || !targetHealth.isAlive) {
            return { success: false, reason: "target_already_dead" };
        }

        const targetIdentity = target.getComponent(IdentityComponent);
        const targetName = targetIdentity?.name ?? target.name;
        const targetEnemyComponent = target.getComponent(EnemyComponent);
        const targetXpReward = targetEnemyComponent?.xpReward ?? 0;
        const targetCombat = this.statResolver.getDerivedCombatStats(target);

        if (this.rollUnit() < targetCombat.instantDeathResistance) {
            const survivedAtOne = this.rollUnit() >= 0.5;
            if (survivedAtOne && targetHealth.current > 1) {
                targetHealth.current = 1;
            }

            return {
                success: true,
                attackerId,
                targetId,
                targetName,
                prevented: true,
                outcome: survivedAtOne ? "survived_at_one" : "resisted",
                remainingHealth: targetHealth.current,
                targetDefeated: false,
                targetDestroyed: false,
            };
        }

        const damage = targetHealth.current;
        targetHealth.current = 0;

        const targetDestroyed = target.hasComponent(EnemyComponent);
        if (targetDestroyed) {
            this.spatialIndex.removeEntity(targetId);
            this.entityManager.destroyEntity(targetId);
        }

        return {
            success: true,
            attackerId,
            targetId,
            targetName,
            prevented: false,
            outcome: "lethal",
            damage,
            remainingHealth: 0,
            targetDefeated: true,
            targetDestroyed,
        };
    }
}
