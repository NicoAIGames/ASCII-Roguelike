import test from "node:test";
import assert from "node:assert/strict";

import { LevelUpPanel } from "../../src/ui/levelUpPanel.js";
import { Translator } from "../../src/i18n/translator.js";

function createFakeElement(tag = "div") {
    const listeners = new Map();
    const classes = new Set();
    return {
        tagName: tag.toUpperCase(),
        className: "",
        hidden: false,
        disabled: false,
        textContent: "",
        children: [],
        attributes: {},
        classList: {
            add(...tokens) {
                for (const t of tokens) classes.add(t);
            },
            toggle(token, force) {
                if (force === undefined) {
                    if (classes.has(token)) classes.delete(token);
                    else classes.add(token);
                } else if (force) {
                    classes.add(token);
                } else {
                    classes.delete(token);
                }
            },
            contains(token) {
                return classes.has(token);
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

test("LevelUpPanel hides Skills tab until level 5 and switches tabs to buy skills", () => {
    const previousDocument = globalThis.document;
    globalThis.document = {
        createElement(tag) {
            return createFakeElement(tag);
        },
    };

    try {
        const panel = createFakeElement("section");
        const headerMetaElement = createFakeElement("div");
        const tabsElement = createFakeElement("div");
        const attributesTabButton = createFakeElement("button");
        const skillsTabButton = createFakeElement("button");
        const contentElement = createFakeElement("div");
        const previewElement = createFakeElement("div");

        const spentAttributes = [];
        const learnedSkills = [];

        const levelUpPanel = new LevelUpPanel({
            panel,
            headerMetaElement,
            tabsElement,
            attributesTabButton,
            skillsTabButton,
            contentElement,
            previewElement,
            translator: new Translator(),
            onSpendAttribute: (id) => {
                spentAttributes.push(id);
                return {
                    experience: {
                        level: 2,
                        xp: 0,
                        xpToNext: 71,
                        unspentAttributePoints: 0,
                        unspentSkillPoints: 0,
                        purchasedSkills: [],
                    },
                    attributes: { luck: 2 },
                };
            },
            onBuySkill: (id) => {
                learnedSkills.push(id);
                return {
                    experience: {
                        level: 5,
                        xp: 0,
                        xpToNext: 280,
                        unspentAttributePoints: 0,
                        unspentSkillPoints: 0,
                        purchasedSkills: [id],
                    },
                    attributes: { luck: 2 },
                };
            },
        });

        // Below level 5: Skills tab stays hidden.
        levelUpPanel.open({
            experience: {
                level: 2,
                xp: 5,
                xpToNext: 71,
                unspentAttributePoints: 1,
                unspentSkillPoints: 0,
                purchasedSkills: [],
            },
            attributes: { strength: 1, luck: 1 },
        });
        assert.equal(tabsElement.hidden, true);
        assert.equal(panel.hidden, false);

        // Clicking +1 on Luck triggers onSpendAttribute("luck").
        const luckRow = contentElement.children[7];
        const luckAddBtn = luckRow.children[1].children[1];
        luckAddBtn.click();
        assert.deepEqual(spentAttributes, ["luck"]);

        // At level 5 with a skill point: Skills tab becomes visible and works.
        levelUpPanel.open({
            experience: {
                level: 5,
                xp: 10,
                xpToNext: 280,
                unspentAttributePoints: 0,
                unspentSkillPoints: 1,
                purchasedSkills: [],
            },
            attributes: { strength: 1, luck: 2 },
        });
        assert.equal(tabsElement.hidden, false);

        skillsTabButton.click();
        const firstSkillLearnBtn = contentElement.children[0].children[1];
        firstSkillLearnBtn.click();
        assert.deepEqual(learnedSkills, ["iron_skin"]);
    } finally {
        globalThis.document = previousDocument;
    }
});
