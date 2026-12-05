import test from "node:test";
import assert from "node:assert/strict";

import { SimulationClock } from "../../src/temporal/simulationClock.js";
import { TurnScheduler } from "../../src/temporal/turnScheduler.js";
import { TickWaveController } from "../../src/app/tickWaveController.js";
import { GameSettings } from "../../src/config/gameSettings.js";

test("SimulationClock tracks discrete integer ticks cleanly", () => {
    const clock = new SimulationClock();
    assert.equal(clock.worldTime, 0);

    assert.equal(clock.advanceTo(100), 100);
    assert.equal(clock.worldTime, 100);

    assert.equal(clock.advanceBy(67), 167);
    assert.equal(clock.worldTime, 167);

    assert.throws(() => clock.advanceTo(150), RangeError);
    assert.throws(() => clock.advanceBy(0.5), RangeError);

    clock.setTime(42);
    assert.equal(clock.worldTime, 42);

    const restored = SimulationClock.fromJSON(clock.toJSON());
    assert.equal(restored.worldTime, 42);
});

test("TurnScheduler breaks equal-tick ties by highest maximumAP then entityId", () => {
    const scheduler = new TurnScheduler();
    scheduler.scheduleActor(1, 100);
    scheduler.scheduleActor(2, 100);
    scheduler.scheduleActor(3, 100);
    scheduler.scheduleActor(4, 83);

    const apByEntity = { 1: 100, 2: 150, 3: 150, 4: 80 };
    const tieBreak = (id) => apByEntity[id] ?? 100;

    assert.deepEqual(scheduler.popNextDueEvent(100, tieBreak), {
        kind: "turn",
        entityId: 4,
        time: 83,
    });
    assert.deepEqual(scheduler.popNextDueEvent(100, tieBreak), {
        kind: "turn",
        entityId: 2,
        time: 100,
    });
    assert.deepEqual(scheduler.popNextDueEvent(100, tieBreak), {
        kind: "turn",
        entityId: 3,
        time: 100,
    });
    assert.deepEqual(scheduler.popNextDueEvent(100, tieBreak), {
        kind: "turn",
        entityId: 1,
        time: 100,
    });
    assert.equal(scheduler.popNextDueEvent(100, tieBreak), null);
});

test("TurnScheduler handles pending windup actions, alignment, and removal", () => {
    const scheduler = new TurnScheduler();
    scheduler.schedulePendingAction(1, 50, 50, { kind: "charged_strike" });

    const pending = scheduler.popNextDueEvent(50);
    assert.equal(pending.kind, "pending_action");
    assert.equal(pending.recoveryTime, 50);
    assert.deepEqual(pending.payload, { kind: "charged_strike" });

    scheduler.scheduleActor(2, 10);
    scheduler.alignActorsToTime([2], 300);
    assert.equal(scheduler.getActor(2).nextTurnTime, 300);

    assert.equal(scheduler.removeActor(2), true);
    assert.equal(scheduler.hasActor(2), false);
});

test("TickWaveController runs adaptive fast/slow waves, instant mode, and turn-rate cap", () => {
    const settings = new GameSettings();
    let currentTime = 1000;
    let scheduledCallback = null;
    let renders = 0;

    function createMockSession() {
        const clock = new SimulationClock(0);
        const turnScheduler = new TurnScheduler();
        turnScheduler.scheduleActor(1, 0);
        let waiting = true;
        let completed = false;

        return {
            player: { id: 1 },
            simulationClock: clock,
            turnScheduler,
            isWaitingForPlayerInput: () => waiting,
            completePreparedAction(prepared) {
                clock.advanceTo(prepared.targetTime);
                waiting = true;
                completed = true;
                return true;
            },
            advanceClockTo(target) {
                clock.advanceTo(target);
                if (target >= 100) {
                    waiting = true;
                }
                return { playerDefeated: false, notableEnemyActivity: false };
            },
            prepareWait(slowRecommended = false) {
                waiting = false;
                completed = false;
                const targetTime = clock.worldTime + 100;
                turnScheduler.scheduleActor(1, targetTime);
                return { accepted: true, targetTime, slowRecommended };
            },
            wasCompleted: () => completed,
        };
    }

    const session = createMockSession();
    const controller = new TickWaveController({
        session,
        settings,
        onRender: () => {
            renders += 1;
        },
        now: () => currentTime,
        requestFrame: (cb) => {
            scheduledCallback = cb;
            return 1;
        },
        cancelFrame: () => {
            scheduledCallback = null;
        },
    });

    // Fast mode: 500 ticks/sec -> 100ms frame advances 50 ticks.
    assert.equal(controller.runAction(() => session.prepareWait(false)), true);
    assert.equal(controller.isBusy(), true);

    // Rate limit blocks immediate second turn attempt.
    currentTime += 50;
    assert.equal(controller.canAcceptNewTurn(currentTime), false);

    scheduledCallback(1100);
    assert.equal(session.simulationClock.worldTime, 50);
    assert.equal(controller.isBusy(), true);

    // Another 100ms finishes tick 100 and frees player input (once 200ms elapsed).
    scheduledCallback(1200);
    assert.equal(session.simulationClock.worldTime, 100);
    assert.equal(controller.isBusy(), false);
    assert.ok(renders >= 3);

    // Slow mode: 300 ticks/sec -> 100ms frame advances 30 ticks.
    currentTime = 1300;
    assert.equal(controller.runAction(() => session.prepareWait(true)), true);
    scheduledCallback(1400);
    assert.equal(session.simulationClock.worldTime, 130);

    // Instant mode skips wave animation immediately.
    controller.cancel();
    settings.tickWaveMode = "instant";
    currentTime = 2000;
    assert.equal(controller.runAction(() => session.prepareWait(false)), true);
    assert.equal(controller.isBusy(), false);
    assert.equal(session.simulationClock.worldTime, 230);
});
