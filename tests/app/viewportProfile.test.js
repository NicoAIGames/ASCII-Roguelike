import test from "node:test";
import assert from "node:assert/strict";

import { computeViewportProfile } from "../../src/app/viewportProfile.js";

test("computeViewportProfile classifies desktop, phone portrait/landscape, and tablets", () => {
    const desktop = computeViewportProfile({
        width: 1440,
        height: 900,
        hasCoarsePointer: false,
        maxTouchPoints: 0,
    });
    assert.deepEqual(desktop, {
        isMobile: false,
        orientation: "landscape",
        isLargeScreen: true,
    });

    const phonePortrait = computeViewportProfile({
        width: 390,
        height: 844,
        hasCoarsePointer: true,
        maxTouchPoints: 5,
    });
    assert.deepEqual(phonePortrait, {
        isMobile: true,
        orientation: "portrait",
        isLargeScreen: false,
    });

    const phoneLandscape = computeViewportProfile({
        width: 844,
        height: 390,
        hasCoarsePointer: true,
        maxTouchPoints: 5,
    });
    assert.deepEqual(phoneLandscape, {
        isMobile: true,
        orientation: "landscape",
        isLargeScreen: false,
    });

    const tabletPortrait = computeViewportProfile({
        width: 768,
        height: 1024,
        hasCoarsePointer: true,
        maxTouchPoints: 5,
    });
    assert.deepEqual(tabletPortrait, {
        isMobile: true,
        orientation: "portrait",
        isLargeScreen: true,
    });
});
