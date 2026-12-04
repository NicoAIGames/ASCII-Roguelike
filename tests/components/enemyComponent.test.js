import test from "node:test";
import assert from "node:assert/strict";
import { EnemyComponent } from "../../src/components/enemyComponent.js";

test("EnemyComponent stores its archetype ID", () => {
    const component = new EnemyComponent("cave_rat");

    assert.equal(component.getArchetypeId(), "cave_rat");
});

test("EnemyComponent rejects an empty archetype ID", () => {
    assert.throws(() => new EnemyComponent(""), TypeError);
});

test("EnemyComponent rejects a non-string archetype ID", () => {
    assert.throws(() => new EnemyComponent(123), TypeError);
});
