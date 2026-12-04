import test from "node:test";
import assert from "node:assert/strict";
import { CombatStatsComponent } from "../../src/components/combatStatsComponent.js";

test("CombatStatsComponent has default damage dice", () => {
    const component = new CombatStatsComponent();

    assert.deepEqual(component.getDamageDice(), {
        count: 1,
        sides: 4,
        bonus: 0,
    });
});

test("CombatStatsComponent accepts custom damage dice", () => {
    const component = new CombatStatsComponent({
        damageDice: { count: 2, sides: 6, bonus: 3 },
    });

    assert.deepEqual(component.getDamageDice(), {
        count: 2,
        sides: 6,
        bonus: 3,
    });
});

test("CombatStatsComponent supports fractional bonuses", () => {
    const component = new CombatStatsComponent({
        damageDice: { count: 1, sides: 8, bonus: 1.5 },
    });

    assert.equal(component.getDamageDice().bonus, 1.5);
});

test("CombatStatsComponent rejects invalid dice counts", () => {
    assert.throws(
        () =>
            new CombatStatsComponent({
                damageDice: { count: 0, sides: 6 },
            }),
        RangeError,
    );
});

test("CombatStatsComponent rejects invalid die sizes", () => {
    assert.throws(
        () =>
            new CombatStatsComponent({
                damageDice: { count: 1, sides: 0 },
            }),
        RangeError,
    );
});

test("CombatStatsComponent rejects non-finite bonuses", () => {
    assert.throws(
        () =>
            new CombatStatsComponent({
                damageDice: { count: 1, sides: 6, bonus: Infinity },
            }),
        TypeError,
    );
});

test("CombatStatsComponent returns a copy of its dice configuration", () => {
    const component = new CombatStatsComponent();
    const dice = component.getDamageDice();

    dice.sides = 100;

    assert.equal(component.getDamageDice().sides, 4);
});

test("CombatStatsComponent can update damage dice", () => {
    const component = new CombatStatsComponent();

    component.setDamageDice({
        count: 2,
        sides: 8,
        bonus: 1,
    });

    assert.deepEqual(component.getDamageDice(), {
        count: 2,
        sides: 8,
        bonus: 1,
    });
});
