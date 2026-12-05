import test from "node:test";
import assert from "node:assert/strict";

import { AttributeAllocationPanel } from "../../src/ui/attributeAllocationPanel.js";
import { Translator } from "../../src/i18n/translator.js";

function createFakeElement(tag = "div") {
    const listeners = new Map();
    return {
        tagName: tag.toUpperCase(),
        className: "",
        disabled: false,
        textContent: "",
        children: [],
        attributes: {},
        classList: {
            add(...tokens) {
                this._owner.className = [this._owner.className, ...tokens]
                    .filter(Boolean)
                    .join(" ");
            },
        },
        setAttribute(name, value) {
            this.attributes[name] = value;
        },
        append(...nodes) {
            this.children.push(...nodes);
        },
        appendChild(node) {
            this.children.push(node);
            return node;
        },
        replaceChildren(...nodes) {
            this.children = [...nodes];
        },
        addEventListener(event, handler) {
            listeners.set(event, [...(listeners.get(event) ?? []), handler]);
        },
        click() {
            for (const handler of listeners.get("click") ?? []) {
                handler();
            }
        },
    };
}

function attachClassListOwner(el) {
    el.classList._owner = el;
    return el;
}

test("AttributeAllocationPanel handles balanced preset, reset, escalating costs, and refunds", () => {
    const previousDocument = globalThis.document;
    globalThis.document = {
        createElement(tag) {
            return attachClassListOwner(createFakeElement(tag));
        },
    };

    try {
        const pointsElement = attachClassListOwner(createFakeElement("div"));
        const listElement = attachClassListOwner(createFakeElement("div"));
        const previewElement = attachClassListOwner(createFakeElement("div"));
        const resetButton = attachClassListOwner(createFakeElement("button"));
        const balancedButton = attachClassListOwner(
            createFakeElement("button"),
        );

        const panel = new AttributeAllocationPanel({
            pointsElement,
            listElement,
            previewElement,
            resetButton,
            balancedButton,
            translator: new Translator(),
        });

        // Default allocation sets all 9 attributes to 1 (0 points left).
        assert.equal(panel.getRemainingPoints(), 0);
        assert.equal(panel.getSummaryLabel(), "Allocated");
        assert.equal(panel.increase("strength"), false);

        // Reset zeroes all 9 attributes and frees 9 points.
        resetButton.click();
        assert.equal(panel.getRemainingPoints(), 9);
        assert.equal(panel.getAttributes().constitution, 0);
        assert.equal(panel.getAttributes().endurance, 0);
        assert.equal(panel.getAttributes().luck, 0);
        assert.equal(panel.getSummaryLabel(), "9 pts left");

        // Specialize into Strength using stepped cost (1, 1, 2, 2 => total 6, 3 left).
        assert.equal(panel.increase("strength"), true); // rank 1 (cost 1)
        assert.equal(panel.increase("strength"), true); // rank 2 (cost 1)
        assert.equal(panel.increase("strength"), true); // rank 3 (cost 2)
        assert.equal(panel.increase("strength"), true); // rank 4 (cost 2)
        assert.equal(panel.getRemainingPoints(), 3);

        // Cannot afford rank 5 + follow-ups beyond remaining points cleanly: cost of rank 5 is 3 -> remaining becomes 0.
        assert.equal(panel.increase("strength"), true); // rank 5 (cost 3)
        assert.equal(panel.getRemainingPoints(), 0);
        assert.equal(panel.increase("strength"), false);
        assert.equal(panel.getAttributes().strength, 5);

        // Decreasing refunds rank 5 (3) then rank 4 (2).
        assert.equal(panel.decrease("strength"), true);
        assert.equal(panel.decrease("strength"), true);
        assert.equal(panel.getRemainingPoints(), 5);
        assert.equal(panel.decrease("charisma"), false);

        // Balanced preset restores [1,1,1,1,1,1,1,1,1].
        balancedButton.click();
        assert.equal(panel.getRemainingPoints(), 0);
        assert.equal(panel.getAttributes().strength, 1);
        assert.equal(panel.getAttributes().endurance, 1);
        assert.equal(panel.getAttributes().luck, 1);
    } finally {
        globalThis.document = previousDocument;
    }
});
