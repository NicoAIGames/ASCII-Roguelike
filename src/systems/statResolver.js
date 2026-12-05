import { StatModifierComponent } from "../components/statModifierComponent.js";
import { SpeedComponent } from "../components/speedComponent.js";
import { ActionPointComponent } from "../components/actionPointComponent.js";
import {
    AttributeComponent,
    ATTRIBUTE_IDS,
} from "../components/attributeComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { computeDerivedAttributeStats } from "./attributeRules.js";

/**
 * Resolves effective entity stats by reading registered base component values
 * and applying additive and multiplicative StatModifierComponent modifiers,
 * as well as attribute-derived combat, defense, and survival ratings.
 */
export class StatResolver {
    constructor() {
        this.statDefinitions = new Map();

        this.registerStat("speed", SpeedComponent, "baseSpeed");
        this.registerStat("maximumAP", ActionPointComponent, "baseMaximum");
    }

    /**
     * Associates a stat name with the component class and property holding its base value.
     *
     * @param {string} stat - Unique stat identifier.
     * @param {Function} ComponentType - Component constructor containing the base property.
     * @param {string} property - Property name on the component instance.
     * @returns {StatResolver} `this` for chaining.
     */
    registerStat(stat, ComponentType, property) {
        if (typeof stat !== "string" || !stat.trim()) {
            throw new TypeError("Stat must be a non-empty string.");
        }

        if (typeof ComponentType !== "function") {
            throw new TypeError("ComponentType must be a constructor.");
        }

        if (typeof property !== "string" || !property.trim()) {
            throw new TypeError("Property must be a non-empty string.");
        }

        if (this.statDefinitions.has(stat)) {
            throw new Error(`Stat already registered: ${stat}`);
        }

        this.statDefinitions.set(stat, {
            ComponentType,
            property,
        });

        return this;
    }

    /**
     * Reads the base value for `stat` from `entity`'s registered component and
     * returns the final modified value.
     *
     * @param {object} entity - Target entity.
     * @param {string} stat - Registered stat identifier.
     * @returns {number}
     */
    getEffectiveStat(entity, stat) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        const definition = this.statDefinitions.get(stat);

        if (!definition) {
            throw new Error(`Unknown stat: ${stat}`);
        }

        const component = entity.getComponent(definition.ComponentType);

        if (!component) {
            throw new Error(
                `Entity is missing the component required for stat: ${stat}`,
            );
        }

        const baseValue = component[definition.property];

        const attributeComponent = entity.getComponent(AttributeComponent);
        if (stat === "speed" && attributeComponent) {
            const dex = Math.max(
                0,
                this.getEffectiveValue(
                    entity,
                    "dexterity",
                    attributeComponent.dexterity,
                ),
            );
            const { speedBonus } = computeDerivedAttributeStats({
                dexterity: dex,
            });
            return this.getEffectiveValue(
                entity,
                stat,
                Math.max(0.1, baseValue + speedBonus),
            );
        }

        return this.getEffectiveValue(entity, stat, baseValue);
    }

    /**
     * Returns all 7 effective attributes (`0` baseline if `AttributeComponent` is absent).
     */
    getEffectiveAttributes(entity) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        const attributeComponent = entity.getComponent(AttributeComponent);
        const attributes = {};

        for (const id of ATTRIBUTE_IDS) {
            const base = attributeComponent ? attributeComponent[id] : 0;
            attributes[id] = Math.max(
                0,
                this.getEffectiveValue(entity, id, base),
            );
        }

        return attributes;
    }

    /**
     * Resolves complete combat, armor, evasion, To-Hit, HP/mana, and resistance
     * stats by combining `AttributeComponent`, `CombatStatsComponent`, and
     * `StatModifierComponent` modifiers.
     */
    getDerivedCombatStats(entity) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        const attributes = this.getEffectiveAttributes(entity);
        const combatStats = entity.getComponent(CombatStatsComponent);

        const derived = computeDerivedAttributeStats(attributes, {
            meleeStrengthScale: combatStats?.meleeStrengthScale ?? 1,
            rangedDexScale: combatStats?.rangedDexScale ?? 0,
            isRanged: combatStats?.isRanged ?? false,
        });

        const baseArmorFlat = combatStats?.flatArmor ?? 0;
        const baseArmorPct = combatStats?.percentArmor ?? 0;

        // Toughness scales positive armor values without amplifying armor penalties.
        const scaledArmorFlat =
            baseArmorFlat > 0
                ? baseArmorFlat * derived.armorDefenseMultiplier
                : baseArmorFlat;
        const scaledArmorPct =
            baseArmorPct > 0
                ? baseArmorPct * derived.armorDefenseMultiplier
                : baseArmorPct;

        return {
            attributes,
            maxHealth: Math.max(
                1,
                Math.round(
                    this.getEffectiveValue(
                        entity,
                        "maxHealth",
                        derived.maxHealth,
                    ),
                ),
            ),
            maxStamina: Math.max(
                1,
                Math.round(
                    this.getEffectiveValue(
                        entity,
                        "maxStamina",
                        derived.maxStamina,
                    ),
                ),
            ),
            maxMana: Math.max(
                1,
                Math.round(
                    this.getEffectiveValue(
                        entity,
                        "maxMana",
                        derived.maxMana,
                    ),
                ),
            ),
            carryCapacity: this.getEffectiveValue(
                entity,
                "carryCapacity",
                derived.carryCapacity,
            ),
            physicalDamageBonus: Math.floor(
                this.getEffectiveValue(
                    entity,
                    "physicalDamage",
                    derived.meleeDamageBonus,
                ),
            ),
            toHit: this.getEffectiveValue(
                entity,
                "toHit",
                derived.toHit + (combatStats?.toHitBonus ?? 0),
            ),
            evasion: this.getEffectiveValue(
                entity,
                "evasion",
                derived.evasion + (combatStats?.evasionBonus ?? 0),
            ),
            flatArmor: this.getEffectiveValue(
                entity,
                "flatArmor",
                derived.baseFlatArmor + scaledArmorFlat,
            ),
            percentArmor: this.getEffectiveValue(
                entity,
                "percentArmor",
                derived.basePercentArmor + scaledArmorPct,
            ),
            minDamageOnHit: Math.max(
                0,
                this.getEffectiveValue(
                    entity,
                    "minDamageOnHit",
                    combatStats?.minDamageOnHit ?? 1,
                ),
            ),
            poisonResistance: Math.min(
                0.95,
                Math.max(
                    0,
                    this.getEffectiveValue(
                        entity,
                        "poisonResistance",
                        derived.poisonResistance,
                    ),
                ),
            ),
            mentalResistance: Math.min(
                0.95,
                Math.max(
                    0,
                    this.getEffectiveValue(
                        entity,
                        "mentalResistance",
                        derived.mentalResistance,
                    ),
                ),
            ),
            crowdControlResistance: Math.min(
                0.95,
                Math.max(
                    0,
                    this.getEffectiveValue(
                        entity,
                        "crowdControlResistance",
                        derived.crowdControlResistance,
                    ),
                ),
            ),
            instantDeathResistance: Math.min(
                0.95,
                Math.max(
                    0,
                    this.getEffectiveValue(
                        entity,
                        "instantDeathResistance",
                        derived.instantDeathResistance,
                    ),
                ),
            ),
            regenDelayTurns: derived.regenDelayTurns,
            regenAmount: derived.regenAmount,
            maxMana: Math.max(0, derived.maxMana),
            stealth: derived.stealth,
            socialBonus: derived.socialBonus,
            dropSurvivalBonus: derived.dropSurvivalBonus,
            lootQualityBonus: derived.lootQualityBonus,
        };
    }

    /**
     * Applies `entity`'s StatModifierComponent modifiers for `stat` onto `baseValue`
     * using `(baseValue + sum(add)) * product(multiply)`.
     *
     * @param {object} entity - Target entity.
     * @param {string} stat - Stat identifier.
     * @param {number} baseValue - Finite starting value before modifiers.
     * @returns {number}
     */
    getEffectiveValue(entity, stat, baseValue) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        if (typeof stat !== "string" || !stat.trim()) {
            throw new TypeError("Stat must be a non-empty string.");
        }

        if (typeof baseValue !== "number" || !Number.isFinite(baseValue)) {
            throw new TypeError("Base value must be a finite number.");
        }

        const modifierComponent = entity.getComponent(StatModifierComponent);

        if (!modifierComponent) {
            return baseValue;
        }

        const modifiers = modifierComponent.getModifiersForStat(stat);

        let additiveTotal = 0;
        let multiplicativeTotal = 1;

        for (const modifier of modifiers) {
            if (modifier.mode === "add") {
                additiveTotal += modifier.value;
            } else if (modifier.mode === "multiply") {
                multiplicativeTotal *= modifier.value;
            }
        }

        // Additive bonuses are summed before applying multiplicative scaling.
        return (baseValue + additiveTotal) * multiplicativeTotal;
    }
}
