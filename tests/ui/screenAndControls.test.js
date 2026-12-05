import test from "node:test";
import assert from "node:assert/strict";

import { ScreenController, GAME_SCREENS } from "../../src/app/screenController.js";
import { MobileControls } from "../../src/ui/mobileControls.js";
import { InventoryPanel } from "../../src/ui/inventoryPanel.js";
import { Translator } from "../../src/i18n/translator.js";
import { ALL_EQUIPMENT_SLOTS } from "../../src/items/equipmentSlots.js";
import { createItemInstance } from "../../src/items/itemDefinitions.js";

function createFakeElement(tag = "div") {
    const listeners = new Map();
    const classes = new Set();
    return {
        tagName: tag.toUpperCase(),
        className: "",
        style: {},
        dataset: {},
        hidden: false,
        disabled: false,
        textContent: "",
        children: [],
        attributes: {},
        classList: {
            add(...tokens) {
                for (const t of tokens) classes.add(t);
            },
            remove(...tokens) {
                for (const t of tokens) classes.delete(t);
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
        dispatch(event, payload = {}) {
            for (const handler of listeners.get(event) ?? []) {
                handler({ preventDefault() {}, ...payload });
            }
        },
        click() {
            this.dispatch("click");
        },
        focus() {},
    };
}

function createFakeDomControllerEnv() {
    const elements = {
        gameUI: createFakeElement("div"),
        status: createFakeElement("div"),
        actionLogElement: createFakeElement("div"),
        actionLogPanelElement: createFakeElement("section"),
        actionLogEntries: createFakeElement("div"),
        actionLogButton: createFakeElement("button"),
        closeActionLogButton: createFakeElement("button"),
        doorDirectionSelectorElement: createFakeElement("div"),
        doorCollisionPopup: createFakeElement("div"),
        doorPopupOpenButton: createFakeElement("button"),
        doorPopupKickButton: createFakeElement("button"),
        doorPopupCancelButton: createFakeElement("button"),
        mainMenuScreen: createFakeElement("section"),
        startGameButton: createFakeElement("button"),
        characterCreationScreen: createFakeElement("section"),
        characterCreationBackButton: createFakeElement("button"),
        openRaceMenuButton: createFakeElement("button"),
        openClassMenuButton: createFakeElement("button"),
        openAttributesMenuButton: createFakeElement("button"),
        attributesSelectionBadge: createFakeElement("span"),
        raceSelectionScreen: createFakeElement("section"),
        raceSelectionBackButton: createFakeElement("button"),
        classSelectionScreen: createFakeElement("section"),
        classSelectionBackButton: createFakeElement("button"),
        attributeAllocationScreen: createFakeElement("section"),
        attributeAllocationBackButton: createFakeElement("button"),
        attributePointsRemaining: createFakeElement("div"),
        attributeBalancedButton: createFakeElement("button"),
        attributeResetButton: createFakeElement("button"),
        attributeAllocationList: createFakeElement("div"),
        attributePreviewGrid: createFakeElement("div"),
        startRunButton: createFakeElement("button"),
        inventoryButton: createFakeElement("button"),
        closeInventoryButton: createFakeElement("button"),
        inventoryScreen: createFakeElement("section"),
        inventoryWeight: createFakeElement("div"),
        inventoryDetail: createFakeElement("div"),
        inventoryHandChoice: createFakeElement("div"),
        inventoryList: createFakeElement("div"),
        equipmentButton: createFakeElement("button"),
        closeEquipmentButton: createFakeElement("button"),
        equipmentScreen: createFakeElement("section"),
        equipmentSummary: createFakeElement("div"),
        equipmentBodyList: createFakeElement("div"),
        equipmentRingList: createFakeElement("div"),
        pickupScreen: createFakeElement("section"),
        closePickupButton: createFakeElement("button"),
        pickupPickAllButton: createFakeElement("button"),
        pickupList: createFakeElement("div"),
        groundLootBanner: createFakeElement("div"),
        levelUpButton: createFakeElement("button"),
        closeLevelUpButton: createFakeElement("button"),
        mobileLevelUpButton: createFakeElement("button"),
        levelUpScreen: createFakeElement("section"),
        levelUpMeta: createFakeElement("div"),
        levelUpTabs: createFakeElement("div"),
        levelUpTabAttributes: createFakeElement("button"),
        levelUpTabSkills: createFakeElement("button"),
        levelUpContent: createFakeElement("div"),
        levelUpPreviewGrid: createFakeElement("div"),
        settingsButton: createFakeElement("button"),
        dungeonNameElement: createFakeElement("h1"),
        dungeonLevelElement: createFakeElement("span"),
        healthBarElement: createFakeElement("div"),
        healthBarFill: createFakeElement("div"),
        healthNumbersElement: createFakeElement("span"),
        playerLevelElement: createFakeElement("span"),
        xpBarElement: createFakeElement("div"),
        xpBarFill: createFakeElement("div"),
        xpNumbersElement: createFakeElement("span"),
        mobileControlsElement: createFakeElement("div"),
        mobileDpadElement: createFakeElement("div"),
        mobileContextActionsElement: createFakeElement("div"),
        mobileOpenDoorButton: createFakeElement("button"),
        mobileCloseDoorButton: createFakeElement("button"),
        mobileDescendButton: createFakeElement("button"),
        mobileAscendButton: createFakeElement("button"),
        mobilePickupButton: createFakeElement("button"),
        mobileMenuButton: createFakeElement("button"),
        mobileMenuPanelElement: createFakeElement("section"),
        mobileMenuContentElement: createFakeElement("div"),
        closeMobileMenuButton: createFakeElement("button"),
        runSummaryScreen: createFakeElement("section"),
        runSummaryContent: createFakeElement("div"),
        quickRestartButton: createFakeElement("button"),
        returnMainMenuButton: createFakeElement("button"),
    };
    return elements;
}

test("ScreenController wires Start Game -> Start New Run, ground banner count vs name, and single-door auto-open", () => {
    const previousDocument = globalThis.document;
    const previousWindow = globalThis.window;
    globalThis.document = { createElement: (tag) => createFakeElement(tag) };
    globalThis.window = {
        innerWidth: 1280,
        innerHeight: 800,
        addEventListener() {},
        matchMedia() {
            return { matches: false, addEventListener() {} };
        },
    };

    try {
        const elements = createFakeDomControllerEnv();
        const translator = new Translator({ locale: "en" });
        const controller = new ScreenController({ elements, translator });

        let startedConfig = null;
        controller.onStartNewRun = (cfg) => {
            startedConfig = cfg;
        };

        elements.startGameButton.click();
        assert.equal(controller.currentScreen, GAME_SCREENS.CHARACTER_CREATION);

        elements.startRunButton.click();
        assert.ok(startedConfig !== null);

        // Ground banner: 1 item shows item name, 2+ items shows count only.
        const sword = createItemInstance("rusty_shortsword");
        const buckler = createItemInstance("wooden_buckler");
        controller.updateHUD(
            { nameKey: "ui.dungeonDefaultName", level: 1 },
            { current: 20, maximum: 20 },
            null,
            [sword],
        );
        assert.equal(elements.groundLootBanner.hidden, false);
        assert.ok(elements.groundLootBanner.textContent.includes("Rusty Shortsword"));

        controller.updateHUD(
            { nameKey: "ui.dungeonDefaultName", level: 1 },
            { current: 20, maximum: 20 },
            null,
            [sword, buckler],
        );
        assert.equal(elements.groundLootBanner.hidden, false);
        assert.equal(elements.groundLootBanner.textContent, "Ground: 2 items");
        assert.equal(elements.groundLootBanner.textContent.includes("Rusty"), false);

        // Single adjacent door opens immediately when pressing Open without opening direction selector.
        const openedDoors = [];
        controller.session = {
            getAvailableContextActions: () => ({
                canOpenDoor: true,
                canCloseDoor: false,
                openDoorDirections: [{ dx: 1, dy: 0 }],
                closeDoorDirections: [],
                canDescend: false,
                canAscend: false,
                canPickup: false,
                groundItemsHere: [],
            }),
            executeDoorAction: (actionId, dx, dy) => {
                openedDoors.push({ actionId, dx, dy });
                return true;
            },
        };
        controller.startDoorDirectionSelection("open_door");
        assert.deepEqual(openedDoors, [{ actionId: "open_door", dx: 1, dy: 0 }]);
        assert.equal(controller.pendingDoorAction, null);

        // Mobile action log uses 1s timed duration; door collision popup blocks mobile D-pad moves and Cancel closes it.
        assert.equal(controller.actionLog.timedDurationMs, 1000);
        let movedWhilePopupOpen = 0;
        controller.connectSession({
            session: {
                getAvailableContextActions: () => ({}),
                prepareMovePlayer: () => ({ accepted: false }),
                movePlayer: () => {
                    movedWhilePopupOpen += 1;
                    return true;
                },
                waitTurn: () => {
                    movedWhilePopupOpen += 1;
                    return true;
                },
            },
            onRender: () => {},
        });
        controller.openDoorCollisionPopup(1, 0);
        assert.equal(controller.isDoorPopupOpen(), true);
        controller.mobileControls.onDirection(1, 0);
        controller.mobileControls.onWait();
        assert.equal(movedWhilePopupOpen, 0);
        elements.doorPopupCancelButton.click();
        assert.equal(controller.isDoorPopupOpen(), false);
    } finally {
        globalThis.document = previousDocument;
        globalThis.window = previousWindow;
    }
});

test("MobileControls updates pickup label, hides door buttons when popup open, and supports hold-to-move in fast mode", async () => {
    const previousDocument = globalThis.document;
    globalThis.document = { createElement: (tag) => createFakeElement(tag) };

    try {
        const container = createFakeElement("div");
        const dpadElement = createFakeElement("div");
        const contextActionsElement = createFakeElement("div");
        const openDoorButton = createFakeElement("button");
        const closeDoorButton = createFakeElement("button");
        const descendButton = createFakeElement("button");
        const ascendButton = createFakeElement("button");
        const pickupButton = createFakeElement("button");
        const translator = new Translator({ locale: "en" });

        let moves = 0;
        let fastMode = true;
        const controls = new MobileControls({
            container,
            dpadElement,
            contextActionsElement,
            openDoorButton,
            closeDoorButton,
            descendButton,
            ascendButton,
            pickupButton,
            translator,
            holdDelayMs: 45,
            repeatPollMs: 25,
            onDirection: () => {
                moves += 1;
            },
            onWait: () => {},
            canHoldRepeat: () => fastMode,
            canStepHoldRepeat: () => true,
        });

        const sword = createItemInstance("rusty_shortsword");
        const buckler = createItemInstance("wooden_buckler");

        // Door collision popup hides mobile Open/Close door buttons; pickup displays count/name.
        controls.update({
            canOpenDoor: true,
            canCloseDoor: true,
            canPickup: true,
            groundItemsHere: [sword],
            doorPopupOpen: true,
        });
        assert.equal(openDoorButton.hidden, true);
        assert.equal(closeDoorButton.hidden, true);
        assert.equal(pickupButton.hidden, false);
        assert.equal(pickupButton.textContent, "Pick up Rusty Shortsword");

        controls.update({
            canPickup: true,
            groundItemsHere: [sword, buckler],
        });
        assert.equal(pickupButton.textContent, "Pick up 2 items");

        // Quick tap (< holdDelayMs): 0 moves while held briefly, 1 move on release.
        const eastBtn = controls.directionButtons.find(
            (b) => b.dx === 1 && b.dy === 0,
        ).button;
        eastBtn.dispatch("pointerdown");
        assert.equal(moves, 0);
        eastBtn.dispatch("pointerup");
        assert.equal(moves, 1);

        // Press-and-hold past holdDelayMs triggers initial move + repeats while fastMode = true.
        eastBtn.dispatch("pointerdown");
        assert.equal(moves, 1);
        await new Promise((r) => setTimeout(r, 125));
        assert.ok(moves >= 3);
        const beforeStop = moves;
        fastMode = false;
        await new Promise((r) => setTimeout(r, 60));
        eastBtn.dispatch("pointerup");
        assert.equal(moves, beforeStop);
    } finally {
        globalThis.document = previousDocument;
    }
});

test("InventoryPanel auto-equips empty Main -> Off Hand and opens comparison prompt when both hands occupied", () => {
    const previousDocument = globalThis.document;
    globalThis.document = { createElement: (tag) => createFakeElement(tag) };

    try {
        const panel = createFakeElement("section");
        const listElement = createFakeElement("div");
        const detailElement = createFakeElement("div");
        const handChoiceElement = createFakeElement("div");
        handChoiceElement.hidden = true;

        const mainWeapon = createItemInstance("rusty_shortsword");
        const offShield = createItemInstance("wooden_buckler");
        const candCleaver = createItemInstance("heavy_iron_cleaver");

        const equippedCalls = [];
        const makeSlots = (main, off) =>
            ALL_EQUIPMENT_SLOTS.map((slot) => ({
                ...slot,
                item:
                    slot.id === "mainHand"
                        ? main
                        : slot.id === "offHand"
                          ? off
                          : null,
            }));

        const invPanel = new InventoryPanel({
            panel,
            listElement,
            detailElement,
            handChoiceElement,
            translator: new Translator({ locale: "en" }),
            onEquip: (instanceId, slotId) => {
                equippedCalls.push({ instanceId, slotId });
                return null;
            },
        });

        // Empty both -> auto-equips mainHand.
        invPanel.open({
            inventory: [candCleaver],
            equipment: makeSlots(null, null),
        });
        listElement.children[0].children[1].children[1].click();
        assert.deepEqual(equippedCalls, [
            { instanceId: candCleaver.instanceId, slotId: "mainHand" },
        ]);

        // Main occupied, Off empty -> auto-equips offHand.
        equippedCalls.length = 0;
        invPanel.open({
            inventory: [candCleaver],
            equipment: makeSlots(mainWeapon, null),
        });
        listElement.children[0].children[1].children[1].click();
        assert.deepEqual(equippedCalls, [
            { instanceId: candCleaver.instanceId, slotId: "offHand" },
        ]);

        // Both occupied -> opens comparison popup instead of equipping immediately.
        equippedCalls.length = 0;
        invPanel.open({
            inventory: [candCleaver],
            equipment: makeSlots(mainWeapon, offShield),
        });
        listElement.children[0].children[1].children[1].click();
        assert.equal(equippedCalls.length, 0);
        assert.equal(handChoiceElement.hidden, false);
        assert.equal(invPanel.hasOpenHandChoice(), true);

        // Choose Off Hand inside comparison modal -> equips offHand & hides modal.
        const grid = handChoiceElement.children[2];
        const offCard = grid.children[1];
        const offEquipBtn = offCard.children[offCard.children.length - 1];
        offEquipBtn.click();
        assert.deepEqual(equippedCalls, [
            { instanceId: candCleaver.instanceId, slotId: "offHand" },
        ]);
        assert.equal(handChoiceElement.hidden, true);
    } finally {
        globalThis.document = previousDocument;
    }
});

test("ScreenController updates Stamina/Mana bars, desktop/mobile skill hotbars, and Creation Starting Skill badge", () => {
    const previousDocument = globalThis.document;
    const previousWindow = globalThis.window;
    globalThis.window = {
        innerWidth: 1280,
        innerHeight: 800,
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        addEventListener() {},
        removeEventListener() {},
    };
    globalThis.document = {
        createElement: (tag) => {
            const el = createFakeElement(tag);
            el.focus = () => {};
            el.type = "";
            el.value = "";
            el.checked = false;
            return el;
        },
    };

    try {
        const translator = new Translator({ locale: "en" });
        const elements = {
            gameUI: createFakeElement("div"),
            status: createFakeElement("p"),
            actionLogElement: createFakeElement("div"),
            actionLogPanelElement: createFakeElement("section"),
            actionLogEntries: createFakeElement("div"),
            doorDirectionSelectorElement: createFakeElement("div"),
            doorCollisionPopup: createFakeElement("section"),
            doorPopupOpenButton: createFakeElement("button"),
            dungeonNameElement: createFakeElement("span"),
            dungeonLevelElement: createFakeElement("span"),
            healthBarElement: createFakeElement("div"),
            healthBarFill: createFakeElement("div"),
            healthNumbersElement: createFakeElement("span"),
            staminaBarElement: createFakeElement("div"),
            staminaBarFill: createFakeElement("div"),
            staminaNumbersElement: createFakeElement("span"),
            manaBarElement: createFakeElement("div"),
            manaBarFill: createFakeElement("div"),
            manaNumbersElement: createFakeElement("span"),
            skillHotbar: createFakeElement("div"),
            desktopDashButton: createFakeElement("button"),
            desktopChargeButton: createFakeElement("button"),
            openSkillsMenuButton: createFakeElement("button"),
            skillsSelectionBadge: createFakeElement("span"),
            skillCreationScreen: createFakeElement("section"),
            skillCreationBackButton: createFakeElement("button"),
            skillCreationContent: createFakeElement("div"),
        };
        elements.doorCollisionPopup.hidden = true;
        elements.doorPopupOpenButton.focus = () => {};

        const controller = new ScreenController({ elements, translator });
        assert.equal(elements.skillsSelectionBadge.textContent, "1 free skill");

        // Open Character Creation -> Skills, pick "Iron Skin", verify config & badge.
        elements.openSkillsMenuButton.click();
        assert.equal(controller.currentScreen, GAME_SCREENS.SKILL_CREATION);
        const ironSkinSelectBtn =
            elements.skillCreationContent.children[1].children[1].children[0]
                .children[1].children[1];
        ironSkinSelectBtn.click();
        assert.equal(elements.skillsSelectionBadge.textContent, "Iron Skin");
        assert.deepEqual(controller.getCharacterConfig().startingSkills, [
            "iron_skin",
        ]);

        // Update HUD with Stamina, Mana, and learned active skills.
        controller.updateHUD(
            { nameKey: "ui.dungeonDefaultName", level: 1 },
            { current: 55, maximum: 60 },
            null,
            [],
            { stamina: 15, maxStamina: 25, mana: 20, maxMana: 30 },
            {
                hasDash: true,
                canDash: true,
                hasBullRush: true,
                canBullRush: false,
            },
        );
        assert.equal(elements.staminaNumbersElement.textContent, "15 / 25");
        assert.equal(elements.manaNumbersElement.textContent, "20 / 30");
        assert.equal(elements.skillHotbar.hidden, false);
        assert.equal(elements.desktopDashButton.hidden, false);
        assert.equal(elements.desktopDashButton.disabled, false);
        assert.equal(elements.desktopChargeButton.hidden, false);
        assert.equal(elements.desktopChargeButton.disabled, true);
    } finally {
        globalThis.document = previousDocument;
        globalThis.window = previousWindow;
    }
});
