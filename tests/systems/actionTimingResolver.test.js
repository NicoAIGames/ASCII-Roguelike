import test from "node:test";
import assert from "node:assert/strict";

import { ActionTimingResolver } from "../../src/systems/actionTimingResolver.js";
import { StatResolver } from "../../src/systems/statResolver.js";
import { SpeedComponent } from "../../src/components/speedComponent.js";
import { ActionPointComponent } from "../../src/components/actionPointComponent.js";

function createEntity(speed = 1, maximumAP = null) {
    const speedComponent = new SpeedComponent(speed);
    const apComponent =
        maximumAP !== null ? new ActionPointComponent(maximumAP) : null;

    return {
        getComponent(ComponentType) {
            if (ComponentType === SpeedComponent) {
                return speedComponent;
            }

            if (ComponentType === ActionPointComponent) {
                return apComponent ?? undefined;
            }

            return undefined;
        },
    };
}

const statResolver = new StatResolver();
const resolver = new ActionTimingResolver(statResolver);

test("ActionTimingResolver uses the standard interval at speed 1", () => {
    const result = resolver.resolve(createEntity(1), {
        actionCost: 100,
    });

    assert.equal(result.normalInterval, 10);
    assert.equal(result.totalElapsedTime, 10);
});

test("Higher speed reduces the normal interval", () => {
    const result = resolver.resolve(createEntity(2), {
        actionCost: 100,
    });

    assert.equal(result.normalInterval, 5);
    assert.equal(result.totalElapsedTime, 5);
});

test("Lower speed increases the normal interval", () => {
    const result = resolver.resolve(createEntity(0.5), {
        actionCost: 100,
    });

    assert.equal(result.normalInterval, 20);
    assert.equal(result.totalElapsedTime, 20);
});

test("Action cost scales recovery time", () => {
    const result = resolver.resolve(createEntity(1), {
        actionCost: 150,
    });

    assert.equal(result.recoveryTime, 15);
    assert.equal(result.totalElapsedTime, 15);
});

test("Execution delay scales with the caster's normal interval", () => {
    const result = resolver.resolve(createEntity(2), {
        actionCost: 100,
        executionDelay: 0.5,
    });

    assert.equal(result.executionTime, 2.5);
    assert.equal(result.recoveryTime, 5);
    assert.equal(result.totalElapsedTime, 7.5);
});

test("Execution delay and action cost are independent", () => {
    const result = resolver.resolve(createEntity(1), {
        actionCost: 150,
        executionDelay: 0.5,
    });

    assert.equal(result.executionTime, 5);
    assert.equal(result.recoveryTime, 15);
    assert.equal(result.totalElapsedTime, 20);
});

test("Execution delay defaults to zero", () => {
    const result = resolver.resolve(createEntity(), {
        actionCost: 100,
    });

    assert.equal(result.executionTime, 0);
});

test("Zero-cost actions produce zero elapsed time when they have no execution delay", () => {
    const result = resolver.resolve(createEntity(), {
        actionCost: 0,
    });

    assert.equal(result.totalElapsedTime, 0);
});

test("Negative action costs are rejected", () => {
    assert.throws(
        () => resolver.resolve(createEntity(), { actionCost: -1 }),
        RangeError,
    );
});

test("Negative execution delays are rejected", () => {
    assert.throws(
        () =>
            resolver.resolve(createEntity(), {
                actionCost: 100,
                executionDelay: -1,
            }),
        RangeError,
    );
});

test("Non-finite action costs are rejected", () => {
    assert.throws(
        () =>
            resolver.resolve(createEntity(), {
                actionCost: Infinity,
            }),
        RangeError,
    );
});

test("Non-positive effective speed is rejected", () => {
    const invalidSpeedResolver = {
        getEffectiveStat() {
            return 0;
        },
    };

    const invalidResolver = new ActionTimingResolver(invalidSpeedResolver);

    assert.throws(
        () => invalidResolver.resolve(createEntity(), { actionCost: 100 }),
        RangeError,
    );
});

test("Custom base intervals are supported", () => {
    const customResolver = new ActionTimingResolver(statResolver, 20);

    const result = customResolver.resolve(createEntity(2), {
        actionCost: 100,
    });

    assert.equal(result.normalInterval, 10);
    assert.equal(result.totalElapsedTime, 10);
});

test("AP cost scales recovery inversely with maximumAP", () => {
    const fastAction = resolver.resolve(createEntity(1, 100), {
        actionCost: 50,
    });
    assert.equal(fastAction.recoveryTime, 5);

    const slowAction = resolver.resolve(createEntity(1, 100), {
        actionCost: 150,
    });
    assert.equal(slowAction.recoveryTime, 15);

    const highAPActor = resolver.resolve(createEntity(1, 200), {
        actionCost: 100,
    });
    assert.equal(highAPActor.recoveryTime, 5);
});

test("Integer tick mode rounds normal intervals for speed ratios", () => {
    const tickResolver = new ActionTimingResolver(statResolver, 100, {
        integerTicks: true,
    });

    assert.equal(tickResolver.resolve(createEntity(1, 100), { actionCost: 100 }).recoveryTime, 100);
    assert.equal(tickResolver.resolve(createEntity(1.2, 100), { actionCost: 100 }).recoveryTime, 83);
    assert.equal(tickResolver.resolve(createEntity(1.5, 100), { actionCost: 100 }).recoveryTime, 67);
});
