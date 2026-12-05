import test from "node:test";
import assert from "node:assert/strict";

import { LevelUpPanel } from "../../src/ui/levelUpPanel.js";
import { SkillScreenPanel } from "../../src/ui/skillScreenPanel.js";
import { Translator } from "../../src/i18n/translator.js";

function createFakeElement(tag = "div") {
    const listeners = new Map();
    const classes = new Set();
    return {
        tagName: tag.toUpperCase(),
        className: "",
        dataset: {},
        type: "",
        value: "",
        checked: false,
        placeholder: "",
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
        focus() {},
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
        dispatch(event, payload = {}) {
            for (const handler of listeners.get(event) ?? []) {
                handler({ target: this, preventDefault() {}, ...payload });
            }
        },
        click() {
            this.dispatch("click");
        },
    };
}

function findAll(node, predicate, out = []) {
    if (!node) return out;
    if (predicate(node)) out.push(node);
    for (const child of node.children ?? []) {
        findAll(child, predicate, out);
    }
    return out;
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

        // Clicking +1 on Luck (index 8 after Endurance) triggers onSpendAttribute("luck").
        const luckRow = contentElement.children[8];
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
                skillRanks: {},
            },
            attributes: { strength: 1, luck: 2 },
        });
        assert.equal(tabsElement.hidden, false);

        skillsTabButton.click();
        const tier1Section = contentElement.children[1];
        const firstSkillRow = tier1Section.children[1].children[0];
        const firstSkillLearnBtn = firstSkillRow.children[1].children[1];
        firstSkillLearnBtn.click();
        assert.deepEqual(learnedSkills, ["iron_skin"]);
    } finally {
        globalThis.document = previousDocument;
    }
});

test("SkillScreenPanel supports creation free pick, tag popups, collapsed locked Tier 2, details page, and Subskills tab", () => {
    const previousDocument = globalThis.document;
    globalThis.document = { createElement: (tag) => createFakeElement(tag) };

    try {
        const container = createFakeElement("div");
        const creationSelected = [];
        const creationPanel = new SkillScreenPanel({
            container,
            mode: "creation",
            translator: new Translator(),
            onSelectStartingSkill: (skillId) => creationSelected.push(skillId),
        });
        creationPanel.render(null);

        // Tier 1 is expanded at Lv 1, Tier 2 is collapsed by default at Lv 1.
        const tierHeaders = findAll(
            container,
            (n) => n.className === "skill-tier-header",
        );
        assert.equal(tierHeaders.length, 2);
        assert.ok(tierHeaders[0].textContent.startsWith("▼ Tier 1"));
        assert.ok(tierHeaders[1].textContent.startsWith("▶ Tier 2"));

        // Selecting Dash in creation mode updates badge summary & selection list cleanly.
        const dashRow = findAll(
            container,
            (n) => n.className === "attribute-row skill-row",
        ).find((row) => row.children[0].children[0].textContent.startsWith("Dash"));
        assert.ok(dashRow);
        dashRow.children[1].children[1].click();
        assert.deepEqual(creationSelected, ["dash"]);
        assert.deepEqual(creationPanel.getSelectedStartingSkills(), ["dash"]);
        assert.equal(creationPanel.getSummaryLabel(), "Dash");

        // Multi-choice tag popup filtering: open "Effects" popup and check "Uninterruptible".
        const effectsTrigger = findAll(
            container,
            (n) => n.className.includes("skill-tag-trigger"),
        ).find((btn) => btn.textContent.startsWith("Effects"));
        effectsTrigger.click();
        const popupOptions = findAll(
            container,
            (n) => n.className === "skill-tag-option",
        );
        const uncancellableOpt = popupOptions.find(
            (opt) => opt.children[1].textContent === "Uninterruptible",
        );
        uncancellableOpt.children[0].checked = true;
        uncancellableOpt.children[0].dispatch("change");

        const filteredNames = findAll(
            container,
            (n) => n.className === "attribute-row skill-row",
        ).map((row) => row.children[0].children[0].textContent);
        assert.ok(filteredNames.some((t) => t.startsWith("Dash")));
        assert.ok(filteredNames.some((t) => t.startsWith("Bull Rush")));
        assert.equal(filteredNames.some((t) => t.startsWith("Iron Skin")), false);

        // Clear filters & open Dash full details page -> Advanced Details + Subskills tab.
        findAll(container, (n) => n.textContent === "Clear Filters")[0].click();
        const dashDetailsBtn = findAll(
            container,
            (n) => n.className === "attribute-row skill-row",
        )
            .find((row) => row.children[0].children[0].textContent.startsWith("Dash"))
            .children[1].children[0];
        dashDetailsBtn.click();

        const advBtn = findAll(
            container,
            (n) => n.textContent.includes("Advanced Details"),
        )[0];
        advBtn.click();
        const advBox = findAll(
            container,
            (n) => n.className === "skill-advanced-list",
        )[0];
        assert.ok(advBox);
        assert.ok(advBox.children[1].textContent.includes("25-AP"));

        const subskillsTab = findAll(
            container,
            (n) => n.textContent.startsWith("Subskills"),
        )[0];
        subskillsTab.click();
        const subRows = findAll(
            container,
            (n) => n.className === "attribute-row skill-row",
        );
        assert.equal(subRows.length, 1);
        assert.ok(subRows[0].children[0].children[0].textContent.includes("Long Stride"));

        // Progression search & tags hide subskills unless their parent skill is already owned.
        const progContainer = createFakeElement("div");
        const progPanel = new SkillScreenPanel({
            container: progContainer,
            mode: "progression",
            translator: new Translator(),
        });
        progPanel.render({
            experience: { level: 5, unspentSkillPoints: 1, skillRanks: {} },
        });
        progPanel.toggleTag("effect", "subskill");
        const unownedSubRows = findAll(
            progContainer,
            (n) => n.className === "attribute-row skill-row",
        );
        assert.equal(unownedSubRows.length, 0);

        progPanel.render({
            experience: {
                level: 5,
                unspentSkillPoints: 1,
                skillRanks: { dash: 1 },
            },
        });
        const ownedSubNames = findAll(
            progContainer,
            (n) => n.className === "attribute-row skill-row",
        ).map((row) => row.children[0].children[0].textContent);
        assert.equal(ownedSubNames.length, 1);
        assert.ok(ownedSubNames[0].startsWith("Long Stride"));
    } finally {
        globalThis.document = previousDocument;
    }
});
