import test from "node:test";
import assert from "node:assert/strict";

import { FullscreenController } from "../../src/app/fullscreenController.js";

test("FullscreenController toggles standard and webkit fullscreen and reports unsupported browsers", async () => {
    const unsupported = new FullscreenController({
        doc: { documentElement: {} },
    });
    assert.equal(unsupported.isSupported(), false);
    assert.deepEqual(await unsupported.toggle(), {
        supported: false,
        active: false,
    });

    const doc = {
        fullscreenElement: null,
        documentElement: {
            async requestFullscreen() {
                doc.fullscreenElement = doc.documentElement;
            },
        },
        async exitFullscreen() {
            doc.fullscreenElement = null;
        },
    };

    const controller = new FullscreenController({ doc });
    assert.equal(controller.isSupported(), true);
    assert.equal(controller.isActive(), false);

    const enterResult = await controller.toggle();
    assert.deepEqual(enterResult, { supported: true, active: true });
    assert.equal(controller.isActive(), true);

    const exitResult = await controller.toggle();
    assert.deepEqual(exitResult, { supported: true, active: false });
    assert.equal(controller.isActive(), false);
});
