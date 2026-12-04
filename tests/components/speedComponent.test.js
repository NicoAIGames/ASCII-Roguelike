import test from "node:test";
import assert from "node:assert/strict";

import { SpeedComponent } from "../../src/components/speedComponent.js";

test("defaults to standard speed", () => {
    const speed = new SpeedComponent();

    assert.equal(speed.baseSpeed, 1);
});

test("accepts custom base speed", () => {
    const speed = new SpeedComponent(2);

    assert.equal(speed.baseSpeed, 2);
});

test("accepts fractional speed", () => {
    const speed = new SpeedComponent(0.5);

    assert.equal(speed.baseSpeed, 0.5);
});

test("rejects zero speed", () => {
    assert.throws(() => new SpeedComponent(0), /greater than zero/);
});

test("rejects negative speed", () => {
    assert.throws(() => new SpeedComponent(-1), /greater than zero/);
});

test("updates base speed", () => {
    const speed = new SpeedComponent();

    speed.setBaseSpeed(1.5);

    assert.equal(speed.baseSpeed, 1.5);
});

test("rejects invalid speed updates", () => {
    const speed = new SpeedComponent();

    assert.throws(() => speed.setBaseSpeed(0), /greater than zero/);

    assert.equal(speed.baseSpeed, 1);
});
