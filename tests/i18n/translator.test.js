import test from "node:test";
import assert from "node:assert/strict";

import { Translator } from "../../src/i18n/translator.js";

test("Translator interpolates parameters and falls back to English", () => {
    const translator = new Translator();

    assert.equal(
        translator.t("log.combatHitEnemy", { target: "Cave Rat", damage: 3 }),
        "You hit the Cave Rat for 3 damage!",
    );

    translator.registerLocale("pt-BR", {
        "ui.hp": "PV",
    });
    translator.setLocale("pt-BR");

    assert.equal(translator.t("ui.hp"), "PV");
    assert.equal(translator.t("ui.back"), "Back");
    assert.equal(translator.t("missing.key"), "missing.key");
});
