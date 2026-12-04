import test from "node:test";
import assert from "node:assert/strict";

import { ActionPointComponent } from "../../src/components/actionPointComponent.js";

test("ActionPointComponent defaults to 100 maximum AP", () => {
    const component = new ActionPointComponent();

    assert.equal(component.getBaseMaximum(), 100);
});

test("ActionPointComponent accepts a custom maximum AP", () => {
    const component = new ActionPointComponent(150);

    assert.equal(component.getBaseMaximum(), 150);
});

test("ActionPointComponent accepts fractional maximum AP", () => {
    const component = new ActionPointComponent(75.5);

    assert.equal(component.getBaseMaximum(), 75.5);
});

test("ActionPointComponent rejects zero maximum AP", () => {
    assert.throws(() => new ActionPointComponent(0), /greater than zero/);
});

test("ActionPointComponent rejects negative maximum AP", () => {
    assert.throws(() => new ActionPointComponent(-10), /greater than zero/);
});

test("ActionPointComponent updates maximum AP", () => {
    const component = new ActionPointComponent();

    component.setBaseMaximum(125);

    assert.equal(component.getBaseMaximum(), 125);
});

test("ActionPointComponent rejects invalid updates", () => {
    const component = new ActionPointComponent();

    assert.throws(() => component.setBaseMaximum(0), /greater than zero/);

    assert.equal(component.getBaseMaximum(), 100);
});
