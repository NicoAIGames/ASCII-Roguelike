import test from "node:test";
import assert from "node:assert/strict";

import { ProcessContainerComponent } from "../../src/components/processContainerComponent.js";

test("independent processes create separate instances", () => {
    const container = new ProcessContainerComponent();

    const first = container.addProcess({
        type: "poison",
        stackingMode: "independent",
        intensity: 5,
        duration: 10,
        source: "spider",
    });

    const second = container.addProcess({
        type: "poison",
        stackingMode: "independent",
        intensity: 3,
        duration: 4,
        source: "trap",
    });

    const poisons = container.getProcesses("poison");

    assert.equal(poisons.length, 2);
    assert.notEqual(first.id, second.id);
    assert.equal(poisons[0].intensity, 5);
    assert.equal(poisons[1].intensity, 3);
    assert.equal(poisons[0].sources[0], "spider");
    assert.equal(poisons[1].sources[0], "trap");
});

test("intensity stacking increases an existing process", () => {
    const container = new ProcessContainerComponent();

    const first = container.addProcess({
        type: "fire",
        stackingMode: "intensity",
        intensity: 3,
        duration: 10,
    });

    const second = container.addProcess({
        type: "fire",
        stackingMode: "intensity",
        intensity: 2,
        duration: 15,
    });

    const fires = container.getProcesses("fire");

    assert.equal(fires.length, 1);
    assert.equal(first.id, second.id);
    assert.equal(fires[0].intensity, 5);
    assert.equal(fires[0].duration, 15);
});

test("duration stacking adds durations without increasing intensity", () => {
    const container = new ProcessContainerComponent();

    container.addProcess({
        type: "blessing",
        stackingMode: "duration",
        intensity: 2,
        duration: 10,
    });

    container.addProcess({
        type: "blessing",
        stackingMode: "duration",
        intensity: 2,
        duration: 5,
    });

    const [blessing] = container.getProcesses();

    assert.equal(blessing.intensity, 2);
    assert.equal(blessing.duration, 15);
});

test("strongest stacking keeps the stronger application", () => {
    const container = new ProcessContainerComponent();

    container.addProcess({
        type: "slow",
        stackingMode: "strongest",
        intensity: 3,
        duration: 10,
        parameters: { source: "weak spell" },
    });

    container.addProcess({
        type: "slow",
        stackingMode: "strongest",
        intensity: 7,
        duration: 5,
        parameters: { source: "strong spell" },
    });

    const [slow] = container.getProcesses();

    assert.equal(slow.intensity, 7);
    assert.equal(slow.duration, 10);
    assert.equal(slow.parameters.source, "strong spell");
});

test("refresh stacking refreshes duration and preserves the strongest intensity", () => {
    const container = new ProcessContainerComponent();

    container.addProcess({
        type: "regeneration",
        stackingMode: "refresh",
        intensity: 4,
        duration: 10,
    });

    container.addProcess({
        type: "regeneration",
        stackingMode: "refresh",
        intensity: 2,
        duration: 20,
    });

    const [regeneration] = container.getProcesses();

    assert.equal(regeneration.intensity, 4);
    assert.equal(regeneration.duration, 20);
});

test("process updates modify state", () => {
    const container = new ProcessContainerComponent();

    const process = container.addProcess({
        type: "burning",
        intensity: 2,
        duration: 10,
    });

    const updated = container.updateProcess(process.id, {
        intensity: 5,
        duration: 6,
        parameters: { fuelRemaining: 12 },
    });

    const result = container.getProcess(process.id);

    assert.equal(updated, true);
    assert.equal(result.intensity, 5);
    assert.equal(result.duration, 6);
    assert.equal(result.parameters.fuelRemaining, 12);
});

test("processes can be removed individually", () => {
    const container = new ProcessContainerComponent();

    const first = container.addProcess({ type: "poison" });
    container.addProcess({ type: "poison" });

    assert.equal(container.removeProcess(first.id), true);
    assert.equal(container.getProcesses("poison").length, 1);
    assert.equal(container.removeProcess(first.id), false);
});

test("process queries return copies rather than internal state", () => {
    const container = new ProcessContainerComponent();

    container.addProcess({
        type: "fire",
        parameters: { fuel: 10 },
    });

    const result = container.getProcesses();
    result[0].parameters.fuel = 999;

    assert.equal(container.getProcesses()[0].parameters.fuel, 10);
});

test("invalid process data is rejected", () => {
    const container = new ProcessContainerComponent();

    assert.throws(() =>
        container.addProcess({
            type: "poison",
            stackingMode: "unknown",
        }),
    );

    assert.throws(() =>
        container.addProcess({
            type: "poison",
            intensity: -1,
        }),
    );

    assert.throws(() =>
        container.addProcess({
            type: "poison",
            updateInterval: 0,
        }),
    );

    assert.throws(() =>
        container.addProcess({
            type: "poison",
            parameters: [],
        }),
    );
});
