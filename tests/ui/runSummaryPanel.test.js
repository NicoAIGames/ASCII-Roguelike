import test from "node:test";
import assert from "node:assert/strict";

import { RunSummaryPanel } from "../../src/ui/runSummaryPanel.js";
import { Translator } from "../../src/i18n/translator.js";

function createFakeElement(tag = "div") {
    const listeners = new Map();
    return {
        tagName: tag.toUpperCase(),
        className: "",
        hidden: true,
        textContent: "",
        children: [],
        attributes: {},
        focused: false,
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
        focus() {
            this.focused = true;
        },
    };
}

function attachClassListOwner(el) {
    el.classList._owner = el;
    return el;
}

function collectText(node) {
    let out = node.textContent ? [node.textContent] : [];
    for (const child of node.children ?? []) {
        out.push(...collectText(child));
    }
    return out;
}

test("RunSummaryPanel renders stats, cause of death, and dispatches Quick Restart / Main Menu", () => {
    const previousDocument = globalThis.document;
    globalThis.document = {
        createElement(tag) {
            return attachClassListOwner(createFakeElement(tag));
        },
    };

    try {
        const panel = attachClassListOwner(createFakeElement("section"));
        const contentElement = attachClassListOwner(createFakeElement("div"));
        const quickRestartButton = attachClassListOwner(
            createFakeElement("button"),
        );
        const mainMenuButton = attachClassListOwner(
            createFakeElement("button"),
        );

        let quickRestarts = 0;
        let mainMenus = 0;

        const summaryPanel = new RunSummaryPanel({
            panel,
            contentElement,
            quickRestartButton,
            mainMenuButton,
            translator: new Translator(),
            onQuickRestart: () => {
                quickRestarts += 1;
            },
            onMainMenu: () => {
                mainMenus += 1;
            },
        });

        summaryPanel.open({
            worldSeed: "deadbeef12345678",
            causeOfDeath: "Slain by a Cave Rat",
            lastWorldTime: 450,
            deepestLevel: 3,
            turnsTaken: 12,
            enemiesDefeated: 4,
            damageDealt: 18,
            damageTaken: 20,
            tilesExplored: 95,
            doorsOpened: 2,
        });

        assert.equal(panel.hidden, false);
        assert.equal(panel.attributes["aria-hidden"], "false");
        assert.equal(quickRestartButton.focused, true);

        const renderedTexts = collectText(contentElement);
        assert.ok(renderedTexts.includes("Slain by a Cave Rat"));
        assert.ok(renderedTexts.includes("deadbeef12345678"));
        assert.ok(renderedTexts.includes("450"));
        assert.ok(renderedTexts.includes("3"));

        quickRestartButton.click();
        mainMenuButton.click();
        assert.equal(quickRestarts, 1);
        assert.equal(mainMenus, 1);

        summaryPanel.close();
        assert.equal(panel.hidden, true);
        assert.equal(panel.attributes["aria-hidden"], "true");
    } finally {
        globalThis.document = previousDocument;
    }
});
