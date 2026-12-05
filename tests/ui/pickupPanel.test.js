import test from "node:test";
import assert from "node:assert/strict";

import { PickupPanel } from "../../src/ui/pickupPanel.js";
import { Translator } from "../../src/i18n/translator.js";
import { createItemInstance } from "../../src/items/itemDefinitions.js";

function createFakeElement(tag = "div") {
    const listeners = new Map();
    return {
        tagName: tag.toUpperCase(),
        className: "",
        hidden: false,
        disabled: false,
        textContent: "",
        children: [],
        attributes: {},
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

test("PickupPanel lists multiple ground items, takes single items, and closes when Pick All empties the tile", () => {
    const previousDocument = globalThis.document;
    globalThis.document = {
        createElement(tag) {
            return createFakeElement(tag);
        },
    };

    try {
        const panel = createFakeElement("section");
        const listElement = createFakeElement("div");
        const pickAllButton = createFakeElement("button");
        const sword = createItemInstance("rusty_shortsword");
        const buckler = createItemInstance("wooden_buckler");
        let groundItems = [sword, buckler];
        let closedOnEmpty = false;

        const pickupPanel = new PickupPanel({
            panel,
            listElement,
            pickAllButton,
            translator: new Translator({ locale: "en" }),
            onPickItem: (instanceId) => {
                groundItems = groundItems.filter(
                    (item) => item.instanceId !== instanceId,
                );
                return { groundItemsHere: groundItems };
            },
            onPickAll: () => {
                groundItems = [];
                return { groundItemsHere: [] };
            },
            onEmpty: () => {
                closedOnEmpty = true;
            },
        });

        pickupPanel.open({ groundItemsHere: groundItems });
        assert.equal(listElement.children.length, 2);

        // Take first item; one remains.
        const takeFirstBtn = listElement.children[0].children[1].children[0];
        takeFirstBtn.click();
        assert.equal(groundItems.length, 1);
        assert.equal(listElement.children.length, 1);
        assert.equal(closedOnEmpty, false);

        // Pick All clears remaining items and triggers onEmpty.
        pickAllButton.click();
        assert.equal(groundItems.length, 0);
        assert.equal(closedOnEmpty, true);
    } finally {
        globalThis.document = previousDocument;
    }
});
