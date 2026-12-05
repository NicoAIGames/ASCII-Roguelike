import { PositionComponent } from "../components/positionComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { IdentityComponent } from "../components/identityComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";
import { EquipmentComponent } from "../components/equipmentComponent.js";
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
     * Executes a single weapon/unarmed strike from `attacker` against `target`.
     * Accepts optional `overrideDice` and `toHitOffset` for offhand extra strikes.
     */
    resolveSingleStrike(attacker, target, { overrideDice = null, toHitOffset = 0 } = {}) {
        const targetHealth = target.getComponent(HealthComponent);
        const targetPosition = target.getComponent(PositionComponent);

        const attackerCombat = this.statResolver.getDerivedCombatStats(attacker);
        const targetCombat = this.statResolver.getDerivedCombatStats(target);

        const targetIdentity = target.getComponent(IdentityComponent);
        const targetName = targetIdentity?.name ?? target.name;
        const targetEnemyComponent = target.getComponent(EnemyComponent);
        const targetXpReward = targetEnemyComponent?.xpReward ?? 0;

        const hitChance = computeHitChance(
            attackerCombat.toHit + toHitOffset,
            targetCombat.evasion,
        );
        const hitRoll = this.rollUnit();

        if (hitRoll >= hitChance) {
            return {
                success: true,
                hit: false,
                attackerId: attacker.id,
                targetId: target.id,
                targetName,
                targetXpReward: 0,
                targetDrops: [],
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

        const attackerStats = attacker.getComponent(CombatStatsComponent);
        const dice = overrideDice ?? attackerStats.getDamageDice();
        const damageRoll = this.rollDamage(dice);
        const damageMultiplier = attackerStats.damageMultiplier ?? 1;
        const rawDamage = Math.max(
            0,
            Math.round(
                (damageRoll.total + attackerCombat.physicalDamageBonus) *
                    damageMultiplier,
            ),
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
            this.spatialIndex.removeEntity(target.id);
            this.entityManager.destroyEntity(target.id);
        }

        return {
            success: true,
            hit: true,
            attackerId: attacker.id,
            targetId: target.id,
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
     * Executes a melee attack from `attackerId` against `targetId` (plus an extra
     * off-hand weapon strike every 2nd melee attack when an offhand weapon is equipped).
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

        attacker.meleeAttackCount = (attacker.meleeAttackCount ?? 0) + 1;
        const equipment = attacker.getComponent(EquipmentComponent);
        const mainHandItem = equipment?.getItemInSlot("mainHand") ?? null;
        const offHandItem = equipment?.getItemInSlot("offHand") ?? null;

        const hasMainWeapon =
            mainHandItem?.handCategory === "weapon" &&
            Boolean(mainHandItem.damageDice);
        const hasOffWeapon =
            offHandItem?.handCategory === "weapon" &&
            Boolean(offHandItem.damageDice);
        const isOffhandTurn = attacker.meleeAttackCount % 2 === 0;

        const offToHitMod = hasOffWeapon
            ? (offHandItem.modifiers ?? [])
                  .filter((m) => m.stat === "toHit" && m.mode === "add")
                  .reduce((s, m) => s + m.value, 0)
            : 0;

        // Unarmed cannot attack alongside a weapon: if only Off Hand holds a weapon,
        // odd turns swing unarmed and even turns swing solely with the Off Hand weapon.
        if (!hasMainWeapon && hasOffWeapon && isOffhandTurn) {
            const offhandOnly = this.resolveSingleStrike(attacker, target, {
                overrideDice: offHandItem.damageDice,
                toHitOffset: offToHitMod,
            });
            return {
                ...offhandOnly,
                offhandStrike: null,
                attackSource: "offhand",
            };
        }

        const primary = this.resolveSingleStrike(attacker, target);

        // Dual-wielding fires an extra off-hand strike every 2nd turn only alongside a main-hand weapon.
        const canOffhandStrike =
            hasMainWeapon &&
            hasOffWeapon &&
            isOffhandTurn &&
            !primary.targetDefeated &&
            target.active &&
            targetHealth.isAlive;

        if (!canOffhandStrike) {
            return {
                ...primary,
                offhandStrike: null,
                attackSource: hasMainWeapon ? "mainHand" : "unarmed",
            };
        }

        const mainToHitMod = (mainHandItem.modifiers ?? [])
            .filter((m) => m.stat === "toHit" && m.mode === "add")
            .reduce((s, m) => s + m.value, 0);

        const secondary = this.resolveSingleStrike(attacker, target, {
            overrideDice: offHandItem.damageDice,
            toHitOffset: offToHitMod - mainToHitMod,
        });

        return {
            ...primary,
            hit: primary.hit || secondary.hit,
            rolls: primary.hit ? primary.rolls : secondary.rolls,
            damage: primary.damage + secondary.damage,
            targetDefeated: secondary.targetDefeated,
            targetDestroyed: secondary.targetDestroyed,
            remainingHealth: secondary.remainingHealth,
            targetXpReward:
                secondary.targetDestroyed ? secondary.targetXpReward : primary.targetXpReward,
            targetDrops:
                secondary.targetDestroyed ? secondary.targetDrops : primary.targetDrops,
            targetPosition:
                secondary.targetDestroyed ? secondary.targetPosition : primary.targetPosition,
            offhandStrike: secondary,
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
