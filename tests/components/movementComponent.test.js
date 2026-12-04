import test from "node:test";
import assert from "node:assert/strict";

import { MovementComponent } from "../../src/components/movementComponent.js";

test("movement component defaults to walking", () => {
    const movement = new MovementComponent();

    assert.deepEqual(movement.modes, ["walk"]);
    assert.equal(movement.currentMode, "walk");
});

test("movement component supports multiple modes", () => {
    const movement = new MovementComponent({
        modes: ["walk", "fly", "swim"],
    });

    assert.equal(movement.canUseMode("walk"), true);
    assert.equal(movement.canUseMode("fly"), true);
    assert.equal(movement.canUseMode("burrow"), false);
});

test("movement component changes its current mode", () => {
    const movement = new MovementComponent({
        modes: ["walk", "fly"],
    });

    assert.equal(movement.setMode("fly"), true);
    assert.equal(movement.currentMode, "fly");
});

test("movement component rejects unavailable modes", () => {
    const movement = new MovementComponent();

    assert.equal(movement.setMode("fly"), false);
    assert.equal(movement.currentMode, "walk");
});

test("movement component rejects invalid mode definitions", () => {
    assert.throws(
        () => new MovementComponent({ modes: [] }),
        /non-empty array/,
    );

    assert.throws(
        () =>
            new MovementComponent({
                modes: ["walk", "walk"],
            }),
        /duplicates/,
    );

    assert.throws(
        () =>
            new MovementComponent({
                modes: ["walk"],
                currentMode: "fly",
            }),
        /available mode/,
    );
});
