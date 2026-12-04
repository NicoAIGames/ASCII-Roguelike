import test from "node:test";
import assert from "node:assert/strict";

import { KeybindingManager } from "../../src/config/keybindings.js";
import { GameSettings } from "../../src/config/gameSettings.js";

test("KeybindingManager resolves default actions and directional deltas", () => {
    const manager = new KeybindingManager();

    assert.equal(manager.getActionForKey("movement", "w"), "move_up");
    assert.deepEqual(manager.getDeltaForKey("movement", "ArrowRight"), [1, 0]);
    assert.equal(manager.getActionForKey("actions", "o"), "open_door");
    assert.deepEqual(manager.getDeltaForKey("directions", "7"), [-1, -1]);
    assert.equal(manager.getActionForKey("ui", "F1"), "open_settings");
    assert.equal(
        manager.getActionForEvent("actions", { key: "5", code: "Numpad5" }),
        "wait",
    );
    assert.equal(
        manager.getActionForEvent("actions", {
            key: "Clear",
            code: "Numpad5",
        }),
        "wait",
    );
    assert.equal(
        manager.getActionForEvent("actions", { key: "5", code: "Digit5" }),
        null,
    );
});

test("KeybindingManager allows customizing and resetting bindings", () => {
    const manager = new KeybindingManager({
        actions: { open_door: ["e"] },
    });

    assert.equal(manager.getActionForKey("actions", "e"), "open_door");
    assert.equal(manager.getActionForKey("actions", "o"), null);

    manager.reset();
    assert.equal(manager.getActionForKey("actions", "o"), "open_door");
});

test("GameSettings serializes locale and keybindings cleanly", () => {
    const settings = new GameSettings({ locale: "pt-BR" });
    const serialized = settings.toJSON();

    assert.equal(serialized.locale, "pt-BR");
    assert.ok(Array.isArray(serialized.keybindings.movement.move_up));
});
