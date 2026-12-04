import test from "node:test";
import assert from "node:assert/strict";

import { StatModifierComponent } from "../../src/components/statModifierComponent.js";

test("StatModifierComponent starts with no modifiers", () => {
    const component = new StatModifierComponent();

    assert.deepEqual(component.getAllModifiers(), []);
});

test("StatModifierComponent accepts initial modifiers", () => {
    const component = new StatModifierComponent([
        { id: "race-speed", stat: "speed", mode: "multiply", value: 1.2 },
        { id: "equipment-ap", stat: "maximumAP", mode: "add", value: 15 },
    ]);

    assert.equal(component.getAllModifiers().length, 2);
});

test("StatModifierComponent adds a modifier", () => {
    const component = new StatModifierComponent();

    component.addModifier({
        id: "race-speed",
        stat: "speed",
        mode: "multiply",
        value: 1.2,
    });

    assert.equal(component.getAllModifiers().length, 1);
});

test("StatModifierComponent supports decimal values", () => {
    const component = new StatModifierComponent([
        { id: "speed-bonus", stat: "speed", mode: "add", value: 0.25 },
        { id: "time-slow", stat: "speed", mode: "multiply", value: 0.5 },
    ]);

    assert.equal(component.getModifiersForStat("speed")[0].value, 0.25);
    assert.equal(component.getModifiersForStat("speed")[1].value, 0.5);
});

test("StatModifierComponent allows negative additive modifiers", () => {
    const component = new StatModifierComponent([
        { id: "slow", stat: "speed", mode: "add", value: -0.25 },
    ]);

    assert.equal(component.getModifiersForStat("speed")[0].value, -0.25);
});

test("StatModifierComponent allows zero multiplicative modifiers", () => {
    const component = new StatModifierComponent([
        { id: "immobilized", stat: "speed", mode: "multiply", value: 0 },
    ]);

    assert.equal(component.getModifiersForStat("speed")[0].value, 0);
});

test("StatModifierComponent rejects non-array constructor input", () => {
    assert.throws(() => new StatModifierComponent({}), /array/);
});

test("StatModifierComponent rejects empty modifier IDs", () => {
    const component = new StatModifierComponent();

    assert.throws(
        () =>
            component.addModifier({
                id: "",
                stat: "speed",
                mode: "add",
                value: 1,
            }),
        /ID/,
    );
});

test("StatModifierComponent rejects duplicate modifier IDs", () => {
    const component = new StatModifierComponent([
        { id: "bonus", stat: "speed", mode: "add", value: 1 },
    ]);

    assert.throws(
        () =>
            component.addModifier({
                id: "bonus",
                stat: "maximumAP",
                mode: "add",
                value: 10,
            }),
        /Duplicate/,
    );
});

test("StatModifierComponent rejects empty stat names", () => {
    const component = new StatModifierComponent();

    assert.throws(
        () =>
            component.addModifier({
                id: "bonus",
                stat: "",
                mode: "add",
                value: 1,
            }),
        /stat/,
    );
});

test("StatModifierComponent rejects invalid modifier modes", () => {
    const component = new StatModifierComponent();

    assert.throws(
        () =>
            component.addModifier({
                id: "bonus",
                stat: "speed",
                mode: "divide",
                value: 2,
            }),
        /mode/,
    );
});

test("StatModifierComponent rejects non-finite values", () => {
    const component = new StatModifierComponent();

    assert.throws(
        () =>
            component.addModifier({
                id: "bonus",
                stat: "speed",
                mode: "add",
                value: Infinity,
            }),
        /finite/,
    );
});

test("StatModifierComponent rejects negative multiplicative values", () => {
    const component = new StatModifierComponent();

    assert.throws(
        () =>
            component.addModifier({
                id: "bonus",
                stat: "speed",
                mode: "multiply",
                value: -1,
            }),
        /negative/,
    );
});

test("StatModifierComponent removes a modifier by ID", () => {
    const component = new StatModifierComponent([
        { id: "bonus", stat: "speed", mode: "add", value: 1 },
    ]);

    assert.equal(component.removeModifier("bonus"), true);
    assert.equal(component.getAllModifiers().length, 0);
});

test("StatModifierComponent returns false when removing an unknown ID", () => {
    const component = new StatModifierComponent();

    assert.equal(component.removeModifier("unknown"), false);
});

test("StatModifierComponent filters modifiers by stat", () => {
    const component = new StatModifierComponent([
        { id: "speed", stat: "speed", mode: "multiply", value: 1.2 },
        { id: "ap", stat: "maximumAP", mode: "add", value: 15 },
        { id: "speed-bonus", stat: "speed", mode: "add", value: 0.1 },
    ]);

    assert.equal(component.getModifiersForStat("speed").length, 2);
    assert.equal(component.getModifiersForStat("maximumAP").length, 1);
});

test("StatModifierComponent returns copies rather than internal modifier objects", () => {
    const component = new StatModifierComponent([
        { id: "bonus", stat: "speed", mode: "add", value: 1 },
    ]);

    const modifiers = component.getAllModifiers();
    modifiers[0].value = 999;

    assert.equal(component.getAllModifiers()[0].value, 1);
});
