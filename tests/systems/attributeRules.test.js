import test from "node:test";
import assert from "node:assert/strict";

import {
    ATTRIBUTE_IDS,
    AttributeComponent,
} from "../../src/components/attributeComponent.js";
import {
    STARTING_FREE_ATTRIBUTE_POINTS,
    LEVEL_UP_ATTRIBUTE_POINTS,
    LEVEL_UP_SKILL_INTERVAL,
    getCharacterCreationPointCost,
    getTotalCharacterCreationCost,
    getLevelUpAttributeCost,
    getXpRequiredForNextLevel,
    computeLuckDropSurvivalChance,
    computeLuckLootSpawnChance,
    computeLuckLootQualityBonus,
    getItemRankDoubleAtLuck,
    computeDerivedAttributeStats,
    computeHitChance,
    resolveMitigatedDamage,
    computeRegenLuckMultiplier,
    getRegenStepSuccessChance,
    rollOutOfCombatRegen,
} from "../../src/systems/attributeRules.js";

test("AttributeComponent stores all 9 uncapped attributes cleanly", () => {
    const attrs = new AttributeComponent({
        strength: 1000,
        charisma: 2,
        luck: 5,
    });
    assert.equal(ATTRIBUTE_IDS.length, 9);
    assert.ok(ATTRIBUTE_IDS.includes("endurance"));
    assert.equal(attrs.getAttribute("strength"), 1000);
    assert.equal(attrs.getAttribute("constitution"), 0);
    assert.equal(attrs.getAttribute("endurance"), 0);
    assert.equal(attrs.getAttribute("charisma"), 2);
    assert.equal(attrs.getAttribute("luck"), 5);

    attrs.setAttribute("intelligence", 42);
    assert.equal(attrs.getAttribute("intelligence"), 42);

    assert.throws(() => attrs.setAttribute("strength", -1), RangeError);
});

test("Point-buy costs escalate in Character Creation while level-ups stay 1:1 and skill cadence is 5", () => {
    assert.equal(STARTING_FREE_ATTRIBUTE_POINTS, ATTRIBUTE_IDS.length);
    assert.equal(LEVEL_UP_ATTRIBUTE_POINTS, 1);
    assert.equal(LEVEL_UP_SKILL_INTERVAL, 5);
    assert.equal(getLevelUpAttributeCost(), 1);

    assert.equal(getCharacterCreationPointCost(0), 1);
    assert.equal(getCharacterCreationPointCost(1), 1);
    assert.equal(getCharacterCreationPointCost(2), 2);
    assert.equal(getCharacterCreationPointCost(3), 2);
    assert.equal(getTotalCharacterCreationCost(4), 6);
    assert.equal(
        getTotalCharacterCreationCost(1) * ATTRIBUTE_IDS.length,
        STARTING_FREE_ATTRIBUTE_POINTS,
    );

    assert.equal(getXpRequiredForNextLevel(1), 25);
    assert.equal(getXpRequiredForNextLevel(2), 42);
    assert.ok(getXpRequiredForNextLevel(5) > getXpRequiredForNextLevel(2));
    assert.ok(getXpRequiredForNextLevel(20) > getXpRequiredForNextLevel(5) * 4);
    assert.ok(
        computeLuckDropSurvivalChance(100) > computeLuckDropSurvivalChance(1),
    );
    assert.ok(computeLuckDropSurvivalChance(10000) <= 0.98);
    assert.ok(computeLuckLootQualityBonus(50) > computeLuckLootQualityBonus(5));
});

test("Derived attribute rules handle low, CON-10 regen, END stamina/poison, INT mana, and rank-1000 values safely", () => {
    const low = computeDerivedAttributeStats({
        constitution: 0,
        endurance: 0,
        toughness: 0,
        dexterity: 1,
        intelligence: 0,
    });
    assert.equal(low.maxHealth, 50);
    assert.equal(low.maxStamina, 20);
    assert.equal(low.maxMana, 20);
    assert.equal(low.poisonResistance, 0);
    assert.equal(low.regenDelayTurns, null);
    assert.equal(low.speedBonus, 0);

    const endOnly = computeDerivedAttributeStats({
        constitution: 1,
        endurance: 6,
        intelligence: 4,
    });
    assert.equal(endOnly.maxStamina, 50);
    assert.equal(endOnly.maxMana, 40);
    assert.ok(endOnly.poisonResistance > 0);
    assert.equal(
        computeDerivedAttributeStats({ constitution: 50, endurance: 0 })
            .poisonResistance,
        0,
    );

    const regenCap = computeDerivedAttributeStats({ constitution: 10 });
    assert.equal(regenCap.maxHealth, 150);
    assert.equal(regenCap.regenDelayTurns, 1);
    assert.equal(regenCap.regenAmount, 1);

    const extreme = computeDerivedAttributeStats({
        strength: 1000,
        constitution: 1000,
        endurance: 1000,
        toughness: 1000,
        dexterity: 1000,
        intelligence: 1000,
        willpower: 1000,
        charisma: 1000,
    });
    assert.equal(extreme.maxHealth, 10050);
    assert.equal(extreme.maxStamina, 5020);
    assert.equal(extreme.maxMana, 5020);
    assert.equal(extreme.meleeDamageBonus, 1000);
    assert.equal(extreme.regenDelayTurns, 1);
    assert.ok(extreme.regenAmount > 100);
    assert.ok(extreme.poisonResistance < 0.95);
    assert.ok(extreme.instantDeathResistance < 0.9);
});

test("Hit chance and dual armor mitigation handle trade-offs and chip floor properly", () => {
    assert.equal(computeHitChance(0, 0), 0.75);
    assert.equal(computeHitChance(100, 0), 0.95);
    assert.equal(computeHitChance(0, 100), 0.1);

    // Negative percentage armor increases incoming damage before flat reduction.
    assert.equal(
        resolveMitigatedDamage({
            rawDamage: 10,
            flatArmor: 3,
            percentArmor: -20,
            minDamageOnHit: 1,
        }),
        9,
    );

    // Heavy flat/percentage armor leaves 1 chip damage by default, or 0 when unlocked.
    assert.equal(
        resolveMitigatedDamage({
            rawDamage: 10,
            flatArmor: 20,
            percentArmor: 50,
            minDamageOnHit: 1,
        }),
        1,
    );
    assert.equal(
        resolveMitigatedDamage({
            rawDamage: 10,
            flatArmor: 20,
            percentArmor: 50,
            minDamageOnHit: 0,
        }),
        0,
    );
});

test("Out-of-combat Constitution regen heals 0 at CON 0, 1 at CON 1, compounds 1% per 5 ranks, and doubles at 1000 Luck", () => {
    assert.equal(rollOutOfCombatRegen({ constitution: 0 }), 0);
    assert.equal(
        rollOutOfCombatRegen({ constitution: 1, random: () => 0.999 }),
        1,
    );

    // Base first extra point (step 1 unlocked at CON 2) starts at 25%.
    assert.ok(Math.abs(getRegenStepSuccessChance(1, 2, 0) - 0.25) < 1e-9);
    // Step 2 (unlocked at CON 3) starts at half (12.5%).
    assert.ok(Math.abs(getRegenStepSuccessChance(2, 3, 0) - 0.125) < 1e-9);

    // 5 ranks above unlock (CON 7 for step 1): ~1% failure relief with diminishing returns.
    const step1AtCon7 = getRegenStepSuccessChance(1, 7, 0);
    const step1AtCon12 = getRegenStepSuccessChance(1, 12, 0);
    const step1AtCon1000 = getRegenStepSuccessChance(1, 1000, 0);
    assert.ok(Math.abs(step1AtCon7 - (1 - 0.75 / 1.01)) < 1e-9);
    assert.ok(step1AtCon12 > step1AtCon7);
    // Diminishing returns: gain between CON 7->12 shrinks over decades and never reaches 100%.
    assert.ok(step1AtCon1000 > step1AtCon12 && step1AtCon1000 < 0.4);

    // Single smooth Luck function before and after threshold: 1x at 0, exact 2x at 1000, diminishing returns toward 100% (never 100%).
    assert.ok(Math.abs(computeRegenLuckMultiplier(0) - 1) < 1e-9);
    assert.ok(Math.abs(computeRegenLuckMultiplier(1000) - 2) < 1e-9);
    assert.ok(computeRegenLuckMultiplier(10000) > 3.8 && computeRegenLuckMultiplier(10000) < 4);
    assert.ok(computeRegenLuckMultiplier(100000) > 7.5 && computeRegenLuckMultiplier(100000) < 8);

    const p1000 = getRegenStepSuccessChance(1, 2, 1000);
    const p10000 = getRegenStepSuccessChance(1, 2, 10000);
    const p100000 = getRegenStepSuccessChance(1, 2, 100000);
    const pExtreme = getRegenStepSuccessChance(1, 2, 100000000);
    assert.ok(Math.abs(p1000 - 0.5) < 1e-9);
    assert.ok(p10000 > 0.7 && p10000 < 0.8);
    assert.ok(p100000 > 0.84 && p100000 < 0.9);
    assert.ok(pExtreme > 0.95 && pExtreme < 1);

    // Sequential stopping: roll=0.10 passes step 1 (0.25+) and step 2 (0.125+), fails step 3 (~0.0625) -> 3 HP.
    const healed = rollOutOfCombatRegen({
        constitution: 5,
        luck: 0,
        random: () => 0.1,
    });
    assert.equal(healed, 3);
});

test("Shared asymptotic Luck scale governs drop chances and distinct spawn chances across item ranks", () => {
    assert.equal(getItemRankDoubleAtLuck("weak"), 10);
    assert.equal(getItemRankDoubleAtLuck("basic"), 100);
    assert.equal(getItemRankDoubleAtLuck("quality"), 1000);
    assert.equal(getItemRankDoubleAtLuck(3), 10000);

    // Weak rank: 2x at 10 Luck (~60%), ~85-90% (almost every time) at 100 Luck, strictly < 1.0 even at 1M Luck.
    const weakDrop0 = computeLuckDropSurvivalChance(0, { tier: "weak" });
    const weakDrop10 = computeLuckDropSurvivalChance(10, { tier: "weak" });
    const weakDrop100 = computeLuckDropSurvivalChance(100, { tier: "weak" });
    const weakDropExtreme = computeLuckDropSurvivalChance(1000000, { tier: "weak" });
    assert.ok(Math.abs(weakDrop10 - weakDrop0 * 2) < 1e-9);
    assert.ok(weakDrop100 > 0.82 && weakDrop100 < 0.92);
    assert.ok(weakDropExtreme > weakDrop100 && weakDropExtreme < 1);

    // Basic rank: exact 2x at 100 Luck (0.15 -> 0.30), strong diminishing gains at 1000 & 10000, strictly < 1.0.
    const basicDrop0 = computeLuckDropSurvivalChance(0, { tier: "basic" });
    const basicDrop100 = computeLuckDropSurvivalChance(100, { tier: "basic" });
    const basicDrop1000 = computeLuckDropSurvivalChance(1000, { tier: "basic" });
    const basicDrop10000 = computeLuckDropSurvivalChance(10000, { tier: "basic" });
    assert.ok(Math.abs(basicDrop100 - basicDrop0 * 2) < 1e-9);
    assert.ok(basicDrop1000 > 0.45 && basicDrop1000 < 0.6);
    assert.ok(basicDrop10000 > basicDrop1000 && basicDrop10000 < 1);

    // Quality (next) rank: exact 2x at 1000 Luck (0.06 -> 0.12), asymptotic gains at 10k & 100k, strictly < 1.0.
    const qualDrop0 = computeLuckDropSurvivalChance(0, { tier: "quality" });
    const qualDrop1000 = computeLuckDropSurvivalChance(1000, { tier: "quality" });
    const qualDrop10000 = computeLuckDropSurvivalChance(10000, { tier: "quality" });
    const qualDrop100000 = computeLuckDropSurvivalChance(100000, { tier: "quality" });
    assert.ok(Math.abs(qualDrop1000 - qualDrop0 * 2) < 1e-9);
    assert.ok(qualDrop10000 > qualDrop1000 && qualDrop10000 < qualDrop0 * 4);
    assert.ok(qualDrop100000 > qualDrop10000 && qualDrop100000 < 1);

    // Higher ranks are harder to drop at baseline; deeper floors & tougher enemies scale odds up.
    assert.ok(weakDrop0 > basicDrop0 && basicDrop0 > qualDrop0);
    assert.ok(
        computeLuckDropSurvivalChance(0, { tier: "quality", depth: 5, enemyDifficulty: 2 }) >
            qualDrop0,
    );

    // Spawn chances differ from drop chances at baseline but follow the exact same asymptotic Luck scale.
    const basicSpawn0 = computeLuckLootSpawnChance(0, { tier: "basic" });
    const basicSpawn100 = computeLuckLootSpawnChance(100, { tier: "basic" });
    assert.notEqual(basicSpawn0, basicDrop0);
    assert.ok(Math.abs(basicSpawn100 - basicSpawn0 * 2) < 1e-9);
});
